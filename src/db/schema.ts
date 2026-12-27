import * as SQLite from 'expo-sqlite';

export const db = SQLite.openDatabaseSync('backlog.db');

const LEGACY_OWNER_ID = "__legacy__";
const GUEST_OWNER_ID = "__guest__";
let activeOwnerId = LEGACY_OWNER_ID;

export function getActiveOwnerId(): string {
  return activeOwnerId;
}

export function setActiveOwner(
  userId: string | null,
  options: { claimLegacy?: boolean } = {},
): void {
  if (!userId) {
    const claimed = db.getFirstSync(
      "SELECT value FROM app_meta WHERE key = 'legacy_owner_claimed'",
    ) as { value: string } | null;
    // Keep the last account's on-device library usable in local mode after
    // sign-out. Other accounts still use their own owner partition.
    activeOwnerId = claimed?.value ?? LEGACY_OWNER_ID;
    return;
  }

  if (options.claimLegacy) {
    db.execSync("BEGIN IMMEDIATE");
    try {
      const claimed = db.getFirstSync(
        "SELECT value FROM app_meta WHERE key = 'legacy_owner_claimed'",
      ) as { value: string } | null;
      let claimedUserId = claimed?.value ?? null;
      if (!claimed) {
        db.runSync(
          "UPDATE game_entries SET owner_id = ? WHERE owner_id = ?",
          [userId, LEGACY_OWNER_ID],
        );
        db.runSync(
          "INSERT INTO app_meta (key, value) VALUES ('legacy_owner_claimed', ?)",
          [userId],
        );
        claimedUserId = userId;
      }

      // Reclaim guest rows left by older builds only when returning to the
      // account that first claimed this installation.
      if (claimedUserId === userId) {
        db.runSync(
          "UPDATE game_entries SET owner_id = ? WHERE owner_id = ?",
          [userId, GUEST_OWNER_ID],
        );
      }
      db.execSync("COMMIT");
    } catch (error) {
      db.execSync("ROLLBACK");
      throw error;
    }
  }

  activeOwnerId = userId;
}

export function deleteLocalOwnerData(userId: string): void {
  db.execSync("BEGIN IMMEDIATE");
  try {
    db.runSync("DELETE FROM game_entries WHERE owner_id = ?", [userId]);
    db.runSync("DELETE FROM pending_entry_deletions WHERE owner_id = ?", [userId]);
    db.runSync(
      "DELETE FROM app_meta WHERE key = 'legacy_owner_claimed' AND value = ?",
      [userId],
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

export function initializeDatabase() {
  db.execSync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      igdb_id INTEGER,
      title TEXT NOT NULL,
      cover_url TEXT,
      summary TEXT,
      release_year INTEGER,
      genres TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS game_entries (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL REFERENCES games(id),
      platform_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'backlog',
      hours_played REAL DEFAULT 0,
      personal_rating INTEGER,
      notes TEXT,
      started_at INTEGER,
      completed_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      is_public INTEGER NOT NULL DEFAULT 1,
      owner_id TEXT NOT NULL DEFAULT '__legacy__',
      synced_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_entry_deletions (
      entry_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      deleted_at INTEGER NOT NULL,
      PRIMARY KEY (entry_id, owner_id)
    );

    CREATE INDEX IF NOT EXISTS idx_entries_status     ON game_entries(status);
    CREATE INDEX IF NOT EXISTS idx_entries_platform   ON game_entries(platform_id);
    CREATE INDEX IF NOT EXISTS idx_entries_created_at ON game_entries(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_entries_game_id    ON game_entries(game_id);
    CREATE INDEX IF NOT EXISTS idx_games_igdb_id      ON games(igdb_id);
  `);

  const columns = new Set(
    (
      db.getAllSync("PRAGMA table_info(game_entries)") as { name: string }[]
    ).map((column) => column.name),
  );
  const gameColumns = new Set(
    (db.getAllSync("PRAGMA table_info(games)") as { name: string }[]).map(
      (column) => column.name,
    ),
  );
  if (!gameColumns.has("genres")) {
    db.execSync("ALTER TABLE games ADD COLUMN genres TEXT NOT NULL DEFAULT '[]'");
  }

  // Legacy entries stay private when upgrading from a schema that had no
  // visibility control. Newly created entries are explicitly public.
  if (!columns.has("is_public")) {
    db.execSync(
      `ALTER TABLE game_entries ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0`,
    );
  }

  if (!columns.has("owner_id")) {
    db.execSync(
      `ALTER TABLE game_entries ADD COLUMN owner_id TEXT NOT NULL DEFAULT '__legacy__'`,
    );
  }

  // Migration: add synced_at so we can delta-sync only changed rows.
  if (!columns.has("synced_at")) {
    db.execSync(
      `ALTER TABLE game_entries ADD COLUMN synced_at INTEGER`,
    );
  }


  // Index creation must run after legacy columns have been added.
  db.execSync(
    `CREATE INDEX IF NOT EXISTS idx_entries_owner ON game_entries(owner_id)`,
  );
}
