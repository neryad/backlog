import { mapIGDBGame } from "../types/igdb.mapper";
import { GameSearchResult, IGDBGame } from "../types/igdb.types";

const PROXY_URL =
  process.env.EXPO_PUBLIC_IGDB_PROXY_URL ??
  "https://gamelog-proxy.vercel.app/api/games";

export async function searchGames(query: string): Promise<GameSearchResult[]> {
  const safeQuery = query
    .trim()
    .slice(0, 100)
    .replace(/["\\;\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ");
  if (safeQuery.length < 2) return [];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  let response: Response;
  try {
    response = await fetch(PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: `search "${safeQuery}"; fields name, summary, cover.image_id, first_release_date, platforms.name, genres.name; limit 20;`,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) throw new Error("IGDB request failed");

  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Invalid IGDB response");
  return data.map(mapIGDBGame);
}

/** Fetch genre metadata for locally stored games in one IGDB request. */
export async function fetchGenresForIgdbIds(ids: number[]): Promise<Map<number, string[]>> {
  const safeIds = [...new Set(ids)].filter((id) => Number.isSafeInteger(id) && id > 0);
  if (safeIds.length === 0) return new Map();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  let response: Response;
  try {
    response = await fetch(PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: `fields id, genres.name; where id = (${safeIds.join(",")}); limit ${safeIds.length};`,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) throw new Error("IGDB genre lookup failed");
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Invalid IGDB response");
  return new Map((data as IGDBGame[]).map((game) => [
    game.id,
    [...new Set((game.genres ?? []).map((genre) => genre.name).filter(Boolean))],
  ]));
}
