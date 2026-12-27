import { db, getActiveOwnerId } from "../schema";

export type BacklogStats = {
  total: number;
  byStatus: Record<string, number>;
  totalHours: number;
  avgRating: number | null;
  recentlyAdded: { title: string; createdAt: number }[];
  completionRate: number;
};

export type MonthlyRecap = {
  monthLabel: string;
  addedThisMonth: number;
  completedThisMonth: number;
  topRatedThisMonth: { title: string; rating: number }[];
};

export type YearlyRecap = {
  year: number;
  addedGames: number;
  completedGames: number;
  topPlatformId: number | null;
  topGenre: { name: string; gameCount: number } | null;
  mostPlayedGame: {
    title: string;
    coverUrl: string | null;
    totalHours: number;
  } | null;
};

export function getYearlyRecap(year: number): YearlyRecap {
  const yearStart = new Date(year, 0, 1).getTime();
  const nextYearStart = new Date(year + 1, 0, 1).getTime();
  const ownerId = getActiveOwnerId();

  const addedRow = db.getFirstSync(
    `SELECT COUNT(DISTINCT COALESCE(CAST(g.igdb_id AS TEXT), g.id)) as count
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ? AND ge.created_at >= ? AND ge.created_at < ?`,
    [ownerId, yearStart, nextYearStart],
  ) as { count: number };

  const completedRow = db.getFirstSync(
    `SELECT COUNT(DISTINCT COALESCE(CAST(g.igdb_id AS TEXT), g.id)) as count
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ? AND ge.status = 'completed'
       AND ge.completed_at >= ? AND ge.completed_at < ?`,
    [ownerId, yearStart, nextYearStart],
  ) as { count: number };

  const platformRow = db.getFirstSync(
    `SELECT ge.platform_id as platformId,
            COUNT(DISTINCT COALESCE(CAST(g.igdb_id AS TEXT), g.id)) as count
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ? AND ge.created_at >= ? AND ge.created_at < ?
       AND ge.platform_id > 0
     GROUP BY ge.platform_id
     ORDER BY count DESC, ge.platform_id ASC
     LIMIT 1`,
    [ownerId, yearStart, nextYearStart],
  ) as { platformId: number } | null;

  const mostPlayedRow = db.getFirstSync(
    `SELECT g.title as title, g.cover_url as coverUrl,
            SUM(ge.hours_played) as totalHours
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ? AND ge.hours_played > 0
     GROUP BY COALESCE(CAST(g.igdb_id AS TEXT), g.id)
     ORDER BY totalHours DESC, g.title COLLATE NOCASE ASC
     LIMIT 1`,
    [ownerId],
  ) as { title: string; coverUrl: string | null; totalHours: number } | null;

  const genreRows = db.getAllSync(
    `SELECT DISTINCT COALESCE(CAST(g.igdb_id AS TEXT), g.id) as gameKey, g.genres
     FROM game_entries ge JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ? AND ge.created_at >= ? AND ge.created_at < ?`,
    [ownerId, yearStart, nextYearStart],
  ) as { gameKey: string; genres: string | null }[];
  const genreCounts = new Map<string, number>();
  for (const row of genreRows) {
    let genres: unknown;
    try {
      genres = row.genres ? JSON.parse(row.genres) : [];
    } catch {
      genres = [];
    }
    if (!Array.isArray(genres)) continue;
    for (const genre of new Set(genres.filter((item): item is string => typeof item === "string"))) {
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
    }
  }
  const topGenre = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

  return {
    year,
    addedGames: addedRow?.count ?? 0,
    completedGames: completedRow?.count ?? 0,
    topPlatformId: platformRow?.platformId ?? null,
    topGenre: topGenre ? { name: topGenre[0], gameCount: topGenre[1] } : null,
    mostPlayedGame:
      mostPlayedRow && mostPlayedRow.totalHours > 0 ? mostPlayedRow : null,
  };
}

export function getStats(): BacklogStats {
  // Total por status
  const statusRows = db.getAllSync(
    `SELECT ge.status, COUNT(*) as count
     FROM game_entries ge
     WHERE ge.owner_id = ?
     GROUP BY ge.status`,
    [getActiveOwnerId()],
  ) as { status: string; count: number }[];

  const byStatus: Record<string, number> = {};
  let total = 0;
  for (const row of statusRows) {
    byStatus[row.status] = row.count;
    total += row.count;
  }

  // Total horas
  const hoursRow = db.getFirstSync(
    `SELECT SUM(hours_played) as total FROM game_entries WHERE owner_id = ?`,
    [getActiveOwnerId()],
  ) as { total: number | null };

  // Rating promedio
  const ratingRow = db.getFirstSync(
    `SELECT AVG(personal_rating) as avg FROM game_entries
     WHERE owner_id = ? AND personal_rating IS NOT NULL`,
    [getActiveOwnerId()],
  ) as { avg: number | null };

  // Últimos agregados
  // const recentRows = db.getAllSync(
  //   `SELECT g.title, ge.created_at
  //    FROM game_entries ge
  //    JOIN games g ON g.id = ge.game_id
  //    ORDER BY ge.created_at DESC
  //    LIMIT 5`,
  // ) as { title: string; createdAt: number }[];

  const recentRows = db.getAllSync(
    `SELECT g.title, ge.created_at as createdAt
   FROM game_entries ge
   JOIN games g ON g.id = ge.game_id
   WHERE ge.owner_id = ?
   ORDER BY ge.created_at DESC
   LIMIT 5`,
    [getActiveOwnerId()],
  ) as { title: string; createdAt: number }[];

  const completed = byStatus["completed"] ?? 0;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    byStatus,
    totalHours: hoursRow.total ?? 0,
    avgRating: ratingRow.avg ? Math.round(ratingRow.avg * 10) / 10 : null,
    recentlyAdded: recentRows,
    completionRate,
  };
}

export function getMonthlyRecap(now = new Date()): MonthlyRecap {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const monthLabel = now.toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });

  const addedRow = db.getFirstSync(
    `SELECT COUNT(*) as count
     FROM game_entries
     WHERE owner_id = ? AND created_at >= ? AND created_at < ?`,
    [getActiveOwnerId(), monthStart, monthEnd],
  ) as { count: number };

  const completedRow = db.getFirstSync(
    `SELECT COUNT(*) as count
     FROM game_entries
     WHERE owner_id = ?
       AND status = 'completed'
       AND completed_at IS NOT NULL
       AND completed_at >= ?
       AND completed_at < ?`,
    [getActiveOwnerId(), monthStart, monthEnd],
  ) as { count: number };

  const topRatedRows = db.getAllSync(
    `SELECT g.title as title, ge.personal_rating as rating
     FROM game_entries ge
     JOIN games g ON g.id = ge.game_id
     WHERE ge.owner_id = ?
       AND ge.created_at >= ?
       AND ge.created_at < ?
       AND ge.personal_rating IS NOT NULL
     ORDER BY ge.personal_rating DESC, ge.updated_at DESC
     LIMIT 3`,
    [getActiveOwnerId(), monthStart, monthEnd],
  ) as { title: string; rating: number }[];

  return {
    monthLabel,
    addedThisMonth: addedRow?.count ?? 0,
    completedThisMonth: completedRow?.count ?? 0,
    topRatedThisMonth: topRatedRows,
  };
}
