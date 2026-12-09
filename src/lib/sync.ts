import {
  applyCloudEntry,
  clearPendingEntryDeletion,
  getPendingEntryDeletions,
  getUnsyncedEntries,
  getGameEntryById,
  type CloudGameEntry,
} from "../db/queries/game";
import { getActiveOwnerId } from "../db/schema";
import type { GameEntry } from "../types/game";
import { supabase } from "./supabase";

function entryToRow(entry: GameEntry, userId: string) {
  return {
    id: entry.id,
    user_id: userId,
    igdb_id: entry.game?.igdbId ?? null,
    title: entry.game?.title ?? "Unknown",
    cover_url: entry.game?.coverUrl ?? null,
    summary: entry.game?.summary ?? null,
    release_year: entry.game?.releaseYear ?? null,
    platform_id: entry.platformId ?? null,
    status: entry.status,
    personal_rating: entry.personalRating ?? null,
    hours_played: entry.hoursPlayed ?? 0,
    notes: entry.notes ?? null,
    is_public: entry.isPublic,
    created_at: new Date(entry.createdAt).toISOString(),
    updated_at: new Date(entry.updatedAt).toISOString(),
    started_at: entry.startedAt ? new Date(entry.startedAt).toISOString() : null,
    completed_at: entry.completedAt
      ? new Date(entry.completedAt).toISOString()
      : null,
  };
}

const CLOUD_ENTRY_COLUMNS =
  "id,user_id,igdb_id,title,cover_url,summary,release_year,platform_id,status,personal_rating,hours_played,notes,is_public,created_at,updated_at,started_at,completed_at";

async function reconcileEntries(userId: string, ids: string[]): Promise<void> {
  for (let offset = 0; offset < ids.length; offset += 100) {
    const batch = ids.slice(offset, offset + 100);
    const { data, error } = await supabase
      .from("game_entries")
      .select(CLOUD_ENTRY_COLUMNS)
      .eq("user_id", userId)
      .in("id", batch);
    if (error) throw error;
    for (const row of (data ?? []) as CloudGameEntry[]) applyCloudEntry(row);
  }
}

export async function flushPendingDeletions(userId: string): Promise<void> {
  if (getActiveOwnerId() !== userId) return;
  for (const entryId of getPendingEntryDeletions(userId)) {
    const { error } = await supabase
      .from("game_entries")
      .delete()
      .eq("id", entryId)
      .eq("user_id", userId);
    if (error) throw error;
    clearPendingEntryDeletion(entryId, userId);
  }
}

export async function syncBacklogToSupabase(userId: string): Promise<void> {
  try {
    if (getActiveOwnerId() !== userId) return;
    await flushPendingDeletions(userId);
    const entries = getUnsyncedEntries();
    if (entries.length === 0) return;

    const rows = entries.map((entry) => entryToRow(entry, userId));

    const { error } = await supabase
      .from("game_entries")
      .upsert(rows, { onConflict: "user_id,id" });

    if (error) {
      throw error;
    }

    if (__DEV__) console.log(`Synced ${rows.length} entries to Supabase`);
    await reconcileEntries(userId, entries.map((entry) => entry.id));
  } catch (err) {
    if (__DEV__) console.error("Sync failed:", err);
  }
}

export async function syncSingleEntry(
  entryId: string,
  userId: string,
): Promise<void> {
  try {
    if (getActiveOwnerId() !== userId) return;
    await flushPendingDeletions(userId);
    const entry = getGameEntryById(entryId);
    if (!entry) return;

    const { error } = await supabase
      .from("game_entries")
      .upsert(entryToRow(entry, userId), { onConflict: "user_id,id" });

    if (error) {
      throw error;
    }

    await reconcileEntries(userId, [entryId]);
  } catch (err) {
    if (__DEV__) console.error("Single sync failed:", err);
  }
}

export async function deleteSingleEntry(
  _entryId: string,
  userId: string,
): Promise<void> {
  try {
    await flushPendingDeletions(userId);
  } catch (err) {
    if (__DEV__) console.error("Delete sync failed:", err);
  }
}

