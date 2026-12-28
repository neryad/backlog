import {
  applyCloudDeletion,
  applyCloudEntry,
  clearPendingEntryDeletion,
  deduplicateActiveEntriesByGamePlatform,
  getGameEntryById,
  getAllEntriesForActiveOwner,
  getPendingEntryDeletions,
  type CloudGameEntry,
} from "../db/queries/game";
import { getActiveOwnerId } from "../db/schema";
import type { GameEntry } from "../types/game";
import { supabase } from "./supabase";
import { useUIStore } from "../store/ui.store";

type CloudDeletion = {
  user_id: string;
  entry_id: string;
  deleted_at: string;
};

const PAGE_SIZE = 500;
const CLOUD_ENTRY_COLUMNS =
  "id,user_id,igdb_id,title,cover_url,summary,release_year,game_genres,platform_id,status,personal_rating,hours_played,notes,is_public,created_at,updated_at,started_at,completed_at";

function entryToRow(entry: GameEntry, userId: string) {
  return {
    id: entry.id,
    user_id: userId,
    igdb_id: entry.game?.igdbId ?? null,
    title: entry.game?.title ?? "Unknown",
    cover_url: entry.game?.coverUrl ?? null,
    summary: entry.game?.summary ?? null,
    release_year: entry.game?.releaseYear ?? null,
    game_genres: entry.game?.genres ?? [],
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

async function fetchAllCloudEntries(userId: string): Promise<CloudGameEntry[]> {
  const entries: CloudGameEntry[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("game_entries")
      .select(CLOUD_ENTRY_COLUMNS)
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as CloudGameEntry[];
    entries.push(...page);
    if (page.length < PAGE_SIZE) return entries;
  }
}

async function fetchAllCloudDeletions(userId: string): Promise<CloudDeletion[]> {
  const deletions: CloudDeletion[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("game_entry_deletions")
      .select("user_id,entry_id,deleted_at")
      .eq("user_id", userId)
      .order("entry_id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as CloudDeletion[];
    deletions.push(...page);
    if (page.length < PAGE_SIZE) return deletions;
  }
}

/** Persist local deletes before removing their cloud rows. */
export async function flushPendingDeletions(userId: string): Promise<void> {
  if (getActiveOwnerId() !== userId) return;
  const pendingIds = getPendingEntryDeletions(userId);
  if (pendingIds.length === 0) return;

  const { error: tombstoneError } = await supabase
    .from("game_entry_deletions")
    .upsert(
      pendingIds.map((entryId) => ({
        user_id: userId,
        entry_id: entryId,
        deleted_at: new Date().toISOString(),
      })),
      { onConflict: "user_id,entry_id" },
    );
  if (tombstoneError) throw tombstoneError;

  const { error: deleteError } = await supabase
    .from("game_entries")
    .delete()
    .eq("user_id", userId)
    .in("id", pendingIds);
  if (deleteError) throw deleteError;

  for (const entryId of pendingIds) clearPendingEntryDeletion(entryId, userId);
}

async function reconcileEntries(userId: string, ids: string[]): Promise<void> {
  for (let offset = 0; offset < ids.length; offset += 100) {
    const batch = ids.slice(offset, offset + 100);
    const { data, error } = await supabase
      .from("game_entries")
      .select(CLOUD_ENTRY_COLUMNS)
      .eq("user_id", userId)
      .in("id", batch);
    if (error) throw error;
    for (const row of (data ?? []) as CloudGameEntry[]) {
      const local = getGameEntryById(row.id);
      const remoteUpdatedAt = row.updated_at
        ? new Date(row.updated_at).getTime()
        : 0;
      if (!local || Number(local.updatedAt) <= remoteUpdatedAt) {
        applyCloudEntry(row);
      }
    }
  }
}

async function syncUserLibrary(userId: string): Promise<void> {
  if (getActiveOwnerId() !== userId) return;

  await flushPendingDeletions(userId);
  const deletions = await fetchAllCloudDeletions(userId);
  const deletedIds = new Set(deletions.map((item) => item.entry_id));
  for (const deletion of deletions) {
    applyCloudDeletion(deletion.entry_id, userId);
  }
  for (let offset = 0; offset < deletions.length; offset += 100) {
    const ids = deletions.slice(offset, offset + 100).map((item) => item.entry_id);
    const { error } = await supabase
      .from("game_entries")
      .delete()
      .eq("user_id", userId)
      .in("id", ids);
    if (error) throw error;
  }

  const [cloudEntries, localEntries] = await Promise.all([
    fetchAllCloudEntries(userId),
    Promise.resolve(getAllEntriesForActiveOwner()),
  ]);
  const cloudById = new Map(cloudEntries.map((entry) => [entry.id, entry]));
  const localById = new Map(localEntries.map((entry) => [entry.id, entry]));
  const localToUpload: GameEntry[] = [];

  for (const cloudEntry of cloudEntries) {
    if (deletedIds.has(cloudEntry.id)) {
      applyCloudDeletion(cloudEntry.id, userId);
      continue;
    }
    const localEntry = localById.get(cloudEntry.id);
    if (!localEntry) {
      const currentLocal = getGameEntryById(cloudEntry.id);
      if (!currentLocal) applyCloudEntry(cloudEntry);
      continue;
    }

    const localUpdatedAt = Number(localEntry.updatedAt);
    const cloudUpdatedAt = cloudEntry.updated_at
      ? new Date(cloudEntry.updated_at).getTime()
      : 0;
    if (localUpdatedAt > cloudUpdatedAt) {
      localToUpload.push(localEntry);
    } else {
      const currentLocal = getGameEntryById(cloudEntry.id);
      const currentUpdatedAt = currentLocal
        ? Number(currentLocal.updatedAt)
        : 0;
      if (currentUpdatedAt <= cloudUpdatedAt) applyCloudEntry(cloudEntry);
    }
  }

  for (const localEntry of localEntries) {
    if (!cloudById.has(localEntry.id) && !deletedIds.has(localEntry.id)) {
      localToUpload.push(localEntry);
    }
  }

  if (localToUpload.length > 0) {
    for (let offset = 0; offset < localToUpload.length; offset += 100) {
      const batch = localToUpload.slice(offset, offset + 100);
      const { error } = await supabase
        .from("game_entries")
        .upsert(batch.map((entry) => entryToRow(entry, userId)), {
          onConflict: "user_id,id",
        });
      if (error) throw error;
      await reconcileEntries(userId, batch.map((entry) => entry.id));
    }
  }

  if (deduplicateActiveEntriesByGamePlatform() > 0) {
    await flushPendingDeletions(userId);
    // Publish the merged canonical entries in a second pass after duplicate
    // IDs have been tombstoned, so both the merge and removals reach the cloud.
    await syncUserLibrary(userId);
    return;
  }

  if (getActiveOwnerId() === userId) {
    useUIStore.getState().bumpRestoreVersion();
  }
}

const inFlightSyncs = new Map<string, Promise<boolean>>();
const visibleSyncs = new Set<string>();

type SyncOptions = { showProgress?: boolean };

export function syncBacklogToSupabase(
  userId: string,
  { showProgress = true }: SyncOptions = {},
): Promise<boolean> {
  if (getActiveOwnerId() !== userId) return Promise.resolve(false);
  const current = inFlightSyncs.get(userId);
  // A local edit or delete may arrive while a pass is reading its snapshot.
  // Run one more pass afterward so a mutation made during this snapshot is
  // reconciled immediately instead of waiting for another app event.
  if (current) {
    return current.then(() => syncBacklogToSupabase(userId, { showProgress }));
  }

  if (showProgress) {
    visibleSyncs.add(userId);
    useUIStore.getState().setLibrarySyncing(true);
  }
  const task = syncUserLibrary(userId)
    .then(() => true)
    .catch((err) => {
      if (__DEV__) console.error("Sync failed:", err);
      return false;
    })
    .finally(() => {
      if (inFlightSyncs.get(userId) === task) inFlightSyncs.delete(userId);
      visibleSyncs.delete(userId);
      useUIStore.getState().setLibrarySyncing(visibleSyncs.size > 0);
    });
  inFlightSyncs.set(userId, task);
  return task;
}

export async function syncSingleEntry(
  _entryId: string,
  userId: string,
): Promise<void> {
  await syncBacklogToSupabase(userId, { showProgress: false });
}

export async function deleteSingleEntry(
  _entryId: string,
  userId: string,
): Promise<void> {
  await syncBacklogToSupabase(userId, { showProgress: false });
}
