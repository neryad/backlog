-- =========================================================
-- Programar el snapshot semanal de community_ranking
-- =========================================================
-- Requisito previo: Database → Extensions → pg_cron.
--
-- The snapshot is written directly by Postgres. This avoids placing an
-- application secret in migration history or cron.job.

SELECT cron.schedule(
  'weekly-community-snapshot',
  '0 0 * * 1',
  $cron$
  INSERT INTO public.community_rank_snapshots (
    igdb_id,
    week_start,
    rank,
    avg_rating,
    rating_count
  )
  SELECT
    igdb_id,
    date_trunc('week', now() AT TIME ZONE 'UTC')::date,
    rank,
    avg_rating,
    rating_count
  FROM public.community_ranking
  ORDER BY rank
  LIMIT 100
  ON CONFLICT (igdb_id, week_start) DO UPDATE
  SET rank = EXCLUDED.rank,
      avg_rating = EXCLUDED.avg_rating,
      rating_count = EXCLUDED.rating_count;
  $cron$
);
