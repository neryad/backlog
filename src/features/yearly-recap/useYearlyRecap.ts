import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { AppState } from "react-native";
import { getYearlyRecap, YearlyRecap } from "../../db/queries/stats";
import { getActiveYearlyRecapYear, isYearlyRecapPreview } from "./season";
import { useUIStore } from "../../store/ui.store";
import {
  getActiveIgdbIdsMissingGenres,
  updateGameGenresByIgdbId,
} from "../../db/queries/game";
import { fetchGenresForIgdbIds } from "../../api/igdb.client";

let genreBackfill: Promise<void> | null = null;

async function backfillMissingGenres(): Promise<void> {
  if (genreBackfill) return genreBackfill;
  genreBackfill = (async () => {
    const ids = getActiveIgdbIdsMissingGenres();
    for (let offset = 0; offset < ids.length; offset += 100) {
      const genresById = await fetchGenresForIgdbIds(ids.slice(offset, offset + 100));
      for (const [igdbId, genres] of genresById) updateGameGenresByIgdbId(igdbId, genres);
    }
  })().finally(() => {
    genreBackfill = null;
  });
  return genreBackfill;
}

function loadActiveRecap(): YearlyRecap | null {
  const year = getActiveYearlyRecapYear();
  return year == null ? null : getYearlyRecap(year);
}

export function useYearlyRecap(): {
  recap: YearlyRecap | null;
  isPreview: boolean;
} {
  const [recap, setRecap] = useState<YearlyRecap | null>(loadActiveRecap);
  const [isPreview, setIsPreview] = useState(() => {
    const year = getActiveYearlyRecapYear();
    return year != null && isYearlyRecapPreview(year);
  });
  const restoreVersion = useUIStore((state) => state.restoreVersion);

  const refreshSeason = useCallback((forceReload = false) => {
    const now = new Date();
    const activeYear = getActiveYearlyRecapYear(now);
    setIsPreview(activeYear != null && isYearlyRecapPreview(activeYear, now));
    setRecap((current) => {
      if (activeYear == null) return null;
      if (!forceReload && current?.year === activeYear) return current;
      return getYearlyRecap(activeYear);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshSeason(true);
      void backfillMissingGenres()
        .then(() => refreshSeason(true))
        .catch(() => {
          // Recap remains available when IGDB or the network is unavailable.
        });
    }, [refreshSeason, restoreVersion]),
  );

  useEffect(() => {
    const interval = setInterval(refreshSeason, 30_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshSeason(true);
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [refreshSeason]);

  return { recap, isPreview };
}
