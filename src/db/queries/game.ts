import { db, getActiveOwnerId } from "../schema";
import { Game, GameEntry } from "../../types/game";
import { PLATFORMS } from "../../constants/platforms";
import { v4 as uuidv4 } from "uuid";
import { GameSearchResult } from "../../types/igdb.types";

type GameRow = {
  id: string;
  game_id: string;
  platform_id: number;
  status: string;
  hours_played: number;
  personal_rating: number | null;
  notes: string | null;
  started_at: number | null;
  completed_at: number | null;
  created_at: number;
  updated_at: number;
  is_public: number;
  title: string | null;
  cover_url: string | null;
  summary: string | null;
  release_year: number | null;
  igdb_id: number | null;
  genres: string | null;
};

export type CloudGameEntry = {
  id: string;
  user_id: string;
  igdb_id: number | null;
  title: string | null;
  cover_url: string | null;
  summary: string | null;
  release_year: number | null;
  game_genres: string[] | null;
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

function mapEntry(row: GameRow): GameEntry {
  return {
    id: row.id,
    gameId: row.game_id,
    platformId: row.platform_id,
    status: row.status as GameEntry["status"],
    hoursPlayed: row.hours_played,
    personalRating: row.personal_rating,
    notes: row.notes,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isPublic: row.is_public !== 0,
    platform: PLATFORMS.find((platform) => platform.id === row.platform_id),
    game: row.title
      ? ({
          id: row.game_id,
          igdbId: row.igdb_id,
          title: row.title,
          coverUrl: row.cover_url,
          summary: row.summary ?? null,
          releaseYear: row.release_year,
          genres: parseGenres(row.genres),
        } as Game)
      : undefined,
  };
}

function parseGenres(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((genre): genre is string => typeof genre === "string")
      : [];
  } catch {
    return [];
  }
}

export function getGameEntries(status?: string): GameEntry[] {
  const rows = status
    ? db.getAllSync(
        `SELECT ge.*, g.title, g.cover_url, g.summary, g.release_year, g.igdb_id, g.genres
         FROM game_entries ge
         JOIN games g ON g.id = ge.game_id
         WHERE ge.owner_id = ? AND ge.status = ?
         ORDER BY ge.created_at DESC
        `,
        [getActiveOwnerId(), status],
      )
    : db.getAllSync(
        `SELECT ge.*, g.title, g.cover_url, g.summary, g.release_year, g.igdb_id, g.genres
         FROM game_entries ge
         JOIN games g ON g.id = ge.game_id
         WHERE ge.owner_id = ?
         ORDER BY ge.created_at DESC
        `,
        [getActiveOwnerId()],
      );

  return (rows as GameRow[]).map(mapEntry);
}

export function updateEntryStatus(id: string, status: string): void {
  db.runSync(
    `UPDATE game_entries
     SET status = ?,
         started_at = CASE WHEN ? IN ('playing', 'playing-social') AND started_at IS NULL THEN ? ELSE started_at END,
         completed_at = CASE WHEN ? = 'completed' THEN COALESCE(completed_at, ?) ELSE NULL END,
         updated_at = ?
     WHERE id = ? AND owner_id = ?`,
    [status, status, Date.now(), status, Date.now(), Date.now(), id, getActiveOwnerId()],
  );
}

export function insertGame(data: GameSearchResult): string {
  const id = uuidv4();
  const now = Date.now();

  db.runSync(
    `INSERT OR IGNORE INTO games (id, igdb_id, title, cover_url, summary, release_year, genres, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      data.igdbId,
      data.title,
      data.coverUrl,
      data.summary,
      data.releaseYear,
      JSON.stringify(data.genres ?? []),
      now,
      now,
    ],
  );

  return id;
}

export function insertGameEntry(
  gameId: string,
  platformId: number,
  status: string,
): string {
  const id = uuidv4();
  const now = Date.now();

  db.runSync(
    `INSERT INTO game_entries (id, game_id, platform_id, status, hours_played, is_public, created_at, updated_at, owner_id, started_at, completed_at)
     VALUES (?, ?, ?, ?, 0, 1, ?, ?, ?, ?, ?)`,
    [
      id,
      gameId,
      platformId,
      status,
      now,
      now,
      getActiveOwnerId(),
      status === "playing" || status === "playing-social" ? now : null,
      status === "completed" ? now : null,
    ],
  );

  return id;
}

export function gameExistsByIgdbId(igdbId: number): string | null {
  const row = db.getFirstSync(`SELECT id FROM games WHERE igdb_id = ?`, [
    igdbId,
  ]) as { id: string } | null;

  return row?.id ?? null;
}
export function getGameEntryById(id: string): GameEntry | null {
  const row = db.getFirstSync(
    `SELECT ge.*, g.title, g.cover_url, g.release_year, g.igdb_id, g.summary, g.genres
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.id = ? AND ge.owner_id = ?`,
    [id, getActiveOwnerId()],
  ) as GameRow | null;

  if (!row) return null;
  return mapEntry(row);
}

export function updateGameEntry(
  id: string,
  fields: {
    status?: string;
    personalRating?: number | null;
    notes?: string | null;
    hoursPlayed?: number;
    isPublic?: boolean;
  },
): void {
  const sets: string[] = [];
  const values: (string | number | null)[] = [];

  if (fields.status !== undefined) {
    sets.push("status = ?");
    values.push(fields.status);
    if (fields.status === "playing" || fields.status === "playing-social") {
      sets.push("started_at = COALESCE(started_at, ?)");
      values.push(Date.now());
    }
    if (fields.status === "completed") {
      sets.push("completed_at = COALESCE(completed_at, ?)");
      values.push(Date.now());
    } else {
      sets.push("completed_at = NULL");
    }
  }
  if (fields.personalRating !== undefined) {
    sets.push("personal_rating = ?");
    values.push(fields.personalRating);
  }
  if (fields.notes !== undefined) {
    sets.push("notes = ?");
    values.push(fields.notes);
  }
  if (fields.hoursPlayed !== undefined) {
    sets.push("hours_played = ?");
    values.push(fields.hoursPlayed);
  }
  if (fields.isPublic !== undefined) {
    sets.push("is_public = ?");
    values.push(fields.isPublic ? 1 : 0);
  }

  sets.push("updated_at = ?");
  values.push(Date.now());
  values.push(id);
  values.push(getActiveOwnerId());

  db.runSync(
    `UPDATE game_entries SET ${sets.join(", ")} WHERE id = ? AND owner_id = ?`,
    values,
  );
}

export function deleteGameEntry(id: string): void {
  const ownerId = getActiveOwnerId();
  db.execSync("BEGIN IMMEDIATE");
  try {
    if (!ownerId.startsWith("__")) {
      db.runSync(
        `INSERT OR REPLACE INTO pending_entry_deletions (entry_id, owner_id, deleted_at)
         VALUES (?, ?, ?)`,
        [id, ownerId, Date.now()],
      );
    }
    db.runSync(`DELETE FROM game_entries WHERE id = ? AND owner_id = ?`, [id, ownerId]);
    db.execSync("COMMIT");
  } catch (error) {
    db.execSync("ROLLBACK");
    throw error;
  }
}

/** Remove an entry because a confirmed cloud tombstone says it was deleted. */
export function applyCloudDeletion(entryId: string, ownerId: string): void {
  db.execSync("BEGIN IMMEDIATE");
  try {
    db.runSync("DELETE FROM game_entries WHERE id = ? AND owner_id = ?", [
      entryId,
      ownerId,
    ]);
    db.runSync(
      "DELETE FROM pending_entry_deletions WHERE entry_id = ? AND owner_id = ?",
      [entryId, ownerId],
    );
    db.execSync(
      `DELETE FROM games
       WHERE NOT EXISTS (SELECT 1 FROM game_entries WHERE game_entries.game_id = games.id)`,
    );
    db.execSync("COMMIT");
  } catch (error) {
    db.execSync("ROLLBACK");
    throw error;
  }
}

export function getAllEntriesForActiveOwner(): GameEntry[] {
  return getGameEntries();
}

export function getActiveIgdbIdsMissingGenres(): number[] {
  const rows = db.getAllSync(
    `SELECT DISTINCT g.igdb_id as igdbId
     FROM games g JOIN game_entries ge ON ge.game_id = g.id
     WHERE ge.owner_id = ? AND g.igdb_id IS NOT NULL
       AND (g.genres IS NULL OR g.genres = '' OR g.genres = '[]')`,
    [getActiveOwnerId()],
  ) as { igdbId: number }[];
  return rows.map((row) => row.igdbId);
}

export function updateGameGenresByIgdbId(igdbId: number, genres: string[]): void {
  db.runSync("UPDATE games SET genres = ?, updated_at = ? WHERE igdb_id = ?", [
    JSON.stringify([...new Set(genres)]),
    Date.now(),
    igdbId,
  ]);
}

export function getEntryIdByIgdbAndPlatform(
  igdbId: number,
  platformId: number,
): string | null {
  const row = db.getFirstSync(
    `SELECT ge.id
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ? AND g.igdb_id = ? AND ge.platform_id = ?
     ORDER BY ge.updated_at DESC
     LIMIT 1`,
    [getActiveOwnerId(), igdbId, platformId],
  ) as { id: string } | null;
  return row?.id ?? null;
}

/** Keep one library entry per IGDB game and platform, preserving user data. */
export function deduplicateActiveEntriesByGamePlatform(): number {
  const groups = new Map<string, GameEntry[]>();
  for (const entry of getGameEntries()) {
    const igdbId = entry.game?.igdbId;
    if (igdbId == null) continue;
    const key = `${igdbId}:${entry.platformId}`;
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }

  let removed = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort(
      (a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id),
    );
    const winner = group[0];
    const notes = [...new Set(
      group
        .map((entry) => entry.notes?.trim())
        .filter((note): note is string => Boolean(note)),
    )];
    const mergedNotes = notes.length > 0 ? notes.join("\n\n") : null;
    const hoursPlayed = Math.max(...group.map((entry) => entry.hoursPlayed));
    const startedAtValues = group
      .map((entry) => entry.startedAt)
      .filter((value): value is number => value != null);
    const completedAtValues = group
      .map((entry) => entry.completedAt)
      .filter((value): value is number => value != null);
    const updatedAt =
      Math.max(Date.now(), ...group.map((entry) => entry.updatedAt)) + 1;

    db.runSync(
      `UPDATE game_entries
       SET personal_rating = ?, hours_played = ?, notes = ?,
           started_at = ?, completed_at = ?, created_at = ?, updated_at = ?, synced_at = NULL
       WHERE id = ? AND owner_id = ?`,
      [
        winner.personalRating ??
          group.find((entry) => entry.personalRating != null)?.personalRating ??
          null,
        hoursPlayed,
        mergedNotes,
        startedAtValues.length > 0 ? Math.min(...startedAtValues) : null,
        completedAtValues.length > 0 ? Math.max(...completedAtValues) : null,
        Math.min(...group.map((entry) => entry.createdAt)),
        updatedAt,
        winner.id,
        getActiveOwnerId(),
      ],
    );

    for (const duplicate of group.slice(1)) {
      deleteGameEntry(duplicate.id);
      removed++;
    }
  }

  return removed;
}

export function getUnsyncedEntries(): GameEntry[] {
  const rows = db.getAllSync(
    `SELECT ge.*, g.title, g.cover_url, g.release_year, g.igdb_id, g.summary, g.genres
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ?
       AND (ge.synced_at IS NULL OR ge.updated_at > ge.synced_at)`,
    [getActiveOwnerId()],
  ) as GameRow[];

  return (rows as GameRow[]).map(mapEntry);
}

export function markEntriesSynced(ids: string[], syncedAt: number): void {
  if (ids.length === 0) return;
  const placeholders = ids.map(() => "?").join(",");
  db.runSync(
    `UPDATE game_entries SET synced_at = ?
     WHERE owner_id = ? AND id IN (${placeholders})`,
    [syncedAt, getActiveOwnerId(), ...ids],
  );
}

export function getPendingEntryDeletions(ownerId: string): string[] {
  const rows = db.getAllSync(
    `SELECT entry_id FROM pending_entry_deletions WHERE owner_id = ? ORDER BY deleted_at`,
    [ownerId],
  ) as { entry_id: string }[];
  return rows.map((row) => row.entry_id);
}

export function clearPendingEntryDeletion(entryId: string, ownerId: string): void {
  db.runSync(
    `DELETE FROM pending_entry_deletions WHERE entry_id = ? AND owner_id = ?`,
    [entryId, ownerId],
  );
}

export function applyCloudEntry(row: CloudGameEntry, syncedAt = Date.now()): void {
  if (row.user_id !== getActiveOwnerId()) return;

  const existingEntry = db.getFirstSync(
    `SELECT game_id, owner_id FROM game_entries WHERE id = ?`,
    [row.id],
  ) as { game_id: string; owner_id: string } | null;
  if (existingEntry && existingEntry.owner_id !== row.user_id) return;

  let gameId = existingEntry?.game_id;
  if (!gameId && row.igdb_id != null) {
    gameId = (
      db.getFirstSync(`SELECT id FROM games WHERE igdb_id = ?`, [row.igdb_id]) as
        | { id: string }
        | null
    )?.id;
  }
  if (!gameId) gameId = uuidv4();

  const now = Date.now();
  db.runSync(
    `INSERT INTO games (id, igdb_id, title, cover_url, summary, release_year, genres, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       cover_url = COALESCE(excluded.cover_url, games.cover_url),
       summary = COALESCE(excluded.summary, games.summary),
       release_year = COALESCE(excluded.release_year, games.release_year),
       genres = CASE WHEN excluded.genres != '[]' THEN excluded.genres ELSE games.genres END,
       updated_at = excluded.updated_at`,
    [
      gameId,
      row.igdb_id,
      row.title ?? "Unknown",
      row.cover_url,
      row.summary,
      row.release_year,
      JSON.stringify(row.game_genres ?? []),
      now,
      now,
    ],
  );

  db.runSync(
    `INSERT INTO game_entries (
       id, game_id, platform_id, status, hours_played, personal_rating, notes,
       started_at, completed_at, created_at, updated_at, is_public, owner_id, synced_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       game_id = excluded.game_id,
       platform_id = excluded.platform_id,
       status = excluded.status,
       hours_played = excluded.hours_played,
       personal_rating = excluded.personal_rating,
       notes = excluded.notes,
       started_at = excluded.started_at,
       completed_at = excluded.completed_at,
       created_at = excluded.created_at,
       updated_at = excluded.updated_at,
       is_public = excluded.is_public,
       synced_at = excluded.synced_at
     WHERE game_entries.owner_id = excluded.owner_id`,
    [
      row.id,
      gameId,
      row.platform_id ?? 0,
      row.status ?? "backlog",
      row.hours_played ?? 0,
      row.personal_rating,
      row.notes,
      row.started_at ? new Date(row.started_at).getTime() : null,
      row.completed_at ? new Date(row.completed_at).getTime() : null,
      row.created_at ? new Date(row.created_at).getTime() : now,
      row.updated_at ? new Date(row.updated_at).getTime() : now,
      row.is_public === false ? 0 : 1,
      row.user_id,
      syncedAt,
    ],
  );
}
