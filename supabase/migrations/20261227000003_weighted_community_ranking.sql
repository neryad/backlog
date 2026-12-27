-- Rank games by a Bayesian weighted average while preserving the displayed
-- arithmetic average and rating count. Each user contributes at most one
-- latest rating per IGDB game (the same population used by the current view).
CREATE OR REPLACE VIEW public.community_ranking AS
WITH latest_metadata AS (
  SELECT DISTINCT ON (igdb_id)
    igdb_id,
    title,
    cover_url
  FROM public.game_entries
  WHERE igdb_id IS NOT NULL
  ORDER BY igdb_id, updated_at DESC, id DESC
), latest_user_rating AS (
  SELECT DISTINCT ON (user_id, igdb_id)
    user_id,
    igdb_id,
    personal_rating
  FROM public.game_entries
  WHERE igdb_id IS NOT NULL
    AND personal_rating IS NOT NULL
  ORDER BY user_id, igdb_id, updated_at DESC, id DESC
), global_average AS (
  SELECT AVG(personal_rating)::numeric AS average_rating
  FROM latest_user_rating
), game_scores AS (
  SELECT
    m.igdb_id,
    m.title,
    m.cover_url,
    AVG(r.personal_rating)::numeric AS raw_average,
    ROUND(AVG(r.personal_rating)::numeric, 1) AS avg_rating,
    COUNT(*) AS rating_count
  FROM latest_user_rating r
  JOIN latest_metadata m ON m.igdb_id = r.igdb_id
  GROUP BY m.igdb_id, m.title, m.cover_url
  HAVING COUNT(*) >= 3
)
SELECT
  scores.igdb_id,
  scores.title,
  scores.cover_url,
  scores.avg_rating,
  scores.rating_count,
  RANK() OVER (
    ORDER BY
      (
        scores.rating_count::numeric
          / (scores.rating_count + 10)::numeric * scores.raw_average
        + 10::numeric
          / (scores.rating_count + 10)::numeric * global_average.average_rating
      ) DESC,
      scores.rating_count DESC,
      scores.igdb_id ASC
  ) AS rank
FROM game_scores scores
CROSS JOIN global_average;

-- Existing weekly ranks used the unweighted average. Keep those snapshots for
-- history, but tag new ones so clients do not report a fake rank movement
-- across the algorithm change.
ALTER TABLE public.community_rank_snapshots
  ADD COLUMN IF NOT EXISTS ranking_method text NOT NULL DEFAULT 'arithmetic-v1';

DO $do$
DECLARE
  v_job_id bigint;
  v_command text := $cron$
    INSERT INTO public.community_rank_snapshots (
      igdb_id,
      week_start,
      rank,
      avg_rating,
      rating_count,
      ranking_method
    )
    SELECT
      igdb_id,
      date_trunc('week', now() AT TIME ZONE 'UTC')::date,
      rank,
      avg_rating,
      rating_count,
      'bayesian-v1'
    FROM public.community_ranking
    ORDER BY rank
    LIMIT 100
    ON CONFLICT (igdb_id, week_start) DO UPDATE
    SET rank = EXCLUDED.rank,
        avg_rating = EXCLUDED.avg_rating,
        rating_count = EXCLUDED.rating_count,
        ranking_method = EXCLUDED.ranking_method;
  $cron$;
BEGIN
  SELECT jobid
    INTO v_job_id
  FROM cron.job
  WHERE jobname = 'weekly-community-snapshot';

  IF v_job_id IS NULL THEN
    PERFORM cron.schedule(
      'weekly-community-snapshot',
      '0 0 * * 1',
      v_command
    );
  ELSE
    PERFORM cron.alter_job(
      job_id := v_job_id,
      command := v_command
    );
  END IF;
END;
$do$;
