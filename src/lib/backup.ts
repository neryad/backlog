import { Alert } from "react-native";
import { db } from "../db/schema";
import { markEntriesSynced } from "../db/queries/game";
import { supabase } from "./supabase";
import { flushPendingDeletions } from "./sync";
import { useUIStore } from "../store/ui.store";
import { v4 as uuidv4 } from "uuid";

type SupabaseEntry = {
  id: string;
  user_id: string;
  igdb_id: number | null;
  title: string | null;
  cover_url: string | null;
  summary: string | null;
  release_year: number | null;
  platform_id: number | null;
  status: string | null;
  personal_rating: number | null;
  hours_played: number | null;
  notes: string | null;
  is_public: boolean | null;
  created_at: string | null;
  updated_at: string | null;
  started_at: string | null;
  completed_at: string | null;
};

const RESTORE_PAGE_SIZE = 500;

async function fetchAllCloudEntries(userId: string): Promise<SupabaseEntry[]> {
  const entries: SupabaseEntry[] = [];

  for (let from = 0; ; from += RESTORE_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("game_entries")
      .select(
        "id,user_id,igdb_id,title,cover_url,summary,release_year,platform_id,status,personal_rating,hours_played,notes,is_public,created_at,updated_at,started_at,completed_at",
      )
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(from, from + RESTORE_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data ?? []) as SupabaseEntry[];
    entries.push(...page);
    if (page.length < RESTORE_PAGE_SIZE) break;
  }

  return entries;
}

async function restoreFromSupabase(userId: string): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    await flushPendingDeletions(userId);
  } catch (error) {
    return {
      success: false,
      message: `Restore stopped because pending deletions could not be synced: ${String(error)}`,
    };
  }

  let entries: SupabaseEntry[];
  try {
    entries = await fetchAllCloudEntries(userId);
  } catch (error) {
    return { success: false, message: `Cloud download failed: ${String(error)}` };
  }

  if (entries.length === 0) {
    return {
      success: false,
      message: "No cloud data found for this account",
    };
  }

  db.execSync("BEGIN IMMEDIATE");
  try {
    db.runSync("DELETE FROM game_entries WHERE owner_id = ?", [userId]);

    const now = Date.now();
    let gamesInserted = 0;
    let entriesInserted = 0;
    const restoredIds: string[] = [];
    const gameDedupMap = new Map<number, string>();

    for (const entry of entries) {
      let gameId: string | null = null;

      if (entry.igdb_id != null) {
        const cachedId = gameDedupMap.get(entry.igdb_id);
        if (cachedId) {
          gameId = cachedId;
        } else {
          const existing = db.getFirstSync(
            "SELECT id FROM games WHERE igdb_id = ?",
            [entry.igdb_id],
          ) as { id: string } | null;
          if (existing) {
            gameId = existing.id;
            gameDedupMap.set(entry.igdb_id, existing.id);
          }
        }
      }

      if (!gameId) {
        gameId = uuidv4();
        db.runSync(
          `INSERT INTO games (id, igdb_id, title, cover_url, summary, release_year, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            gameId,
            entry.igdb_id,
            entry.title ?? "Unknown",
            entry.cover_url,
            entry.summary,
            entry.release_year,
            now,
            now,
          ],
        );
        if (entry.igdb_id != null) {
          gameDedupMap.set(entry.igdb_id, gameId);
        }
        gamesInserted++;
      }

      db.runSync(
        `INSERT INTO game_entries (id, game_id, platform_id, status, hours_played, personal_rating, notes, started_at, completed_at, created_at, updated_at, is_public, owner_id, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entry.id,
          gameId,
          entry.platform_id ?? 0,
          entry.status ?? "backlog",
          entry.hours_played ?? 0,
          entry.personal_rating ?? null,
          entry.notes ?? null,
          entry.started_at ? new Date(entry.started_at).getTime() : null,
          entry.completed_at ? new Date(entry.completed_at).getTime() : null,
          entry.created_at ? new Date(entry.created_at).getTime() : now,
          entry.updated_at ? new Date(entry.updated_at).getTime() : now,
          entry.is_public ? 1 : 0,
          userId,
          now,
        ],
      );
      restoredIds.push(entry.id);
      entriesInserted++;
    }

    db.execSync(
      `DELETE FROM games
       WHERE NOT EXISTS (SELECT 1 FROM game_entries WHERE game_entries.game_id = games.id)`,
    );
    db.execSync("COMMIT");
    markEntriesSynced(restoredIds, Date.now());
    useUIStore.getState().bumpRestoreVersion();
    return {
      success: true,
      message: `Restored ${entriesInserted} entries (${gamesInserted} games) from cloud`,
    };
  } catch (error) {
    db.execSync("ROLLBACK");
    return { success: false, message: `Restore failed: ${String(error)}` };
  }
}

export function confirmRestoreFromCloud(
  userId: string,
  onComplete: () => void,
): void {
  Alert.alert(
    "Restore from Cloud",
    "This will replace ALL your current local data with what's saved in the cloud. This cannot be undone. Continue?",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Restore",
        style: "destructive",
        onPress: async () => {
          const result = await restoreFromSupabase(userId);
          Alert.alert(
            result.success ? "Restored" : "Error",
            result.message,
            [{ text: "OK", onPress: onComplete }],
          );
        },
      },
    ],
  );
}
