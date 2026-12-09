-- Production hardening, stage one.
-- Version matches the migration recorded by the production project.
--
-- This migration is intentionally data-preserving and compatible with the
-- currently published mobile client. In particular, the legacy INSERT policy
-- on public.friends remains temporarily available until clients have migrated
-- to public.accept_friend_request(uuid).

-- ---------------------------------------------------------------------------
-- Privileged functions must not inherit PostgreSQL's default PUBLIC EXECUTE.
-- These functions are invoked by database triggers/event triggers, not clients.
-- ---------------------------------------------------------------------------

REVOKE EXECUTE ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable()
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_my_account()
  FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Accept a friend request atomically. The function validates that the caller
-- is the receiver, locks the pending request, creates both friendship rows,
-- and removes the request in a single transaction.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.accept_friend_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_sender_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT sender_id
    INTO v_sender_id
  FROM public.friend_requests
  WHERE id = p_request_id
    AND receiver_id = v_user_id
    AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending friend request not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_sender_id IS NULL OR v_sender_id = v_user_id THEN
    RAISE EXCEPTION 'Invalid friend request' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.friends (user_id, friend_id)
  VALUES
    (v_user_id, v_sender_id),
    (v_sender_id, v_user_id)
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  DELETE FROM public.friend_requests
  WHERE id = p_request_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_friend_request(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_friend_request(uuid)
  TO authenticated;

-- ---------------------------------------------------------------------------
-- RLS policy cleanup. Existing behavior is preserved except that is_public now
-- actually controls profile visibility. All current production profiles were
-- verified as public before this migration was prepared.
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Profiles son públicos para lectura" ON public.profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Usuarios actualizan su propio perfil" ON public.profiles;

CREATE POLICY "Public profiles are viewable by everyone"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (is_public IS TRUE OR (SELECT auth.uid()) = id);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can see their own requests" ON public.friend_requests;
DROP POLICY IF EXISTS "Users can send requests" ON public.friend_requests;
DROP POLICY IF EXISTS "Receiver can update status" ON public.friend_requests;
DROP POLICY IF EXISTS "Users can delete their own requests" ON public.friend_requests;

CREATE POLICY "Users can see their own requests"
  ON public.friend_requests
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = sender_id
    OR (SELECT auth.uid()) = receiver_id
  );

CREATE POLICY "Users can send requests"
  ON public.friend_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = sender_id
    AND receiver_id IS NOT NULL
    AND receiver_id <> sender_id
    AND status = 'pending'
  );

CREATE POLICY "Users can delete their own requests"
  ON public.friend_requests
  FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = sender_id
    OR (SELECT auth.uid()) = receiver_id
  );

DROP POLICY IF EXISTS "Users can see their own friends" ON public.friends;
DROP POLICY IF EXISTS "Users can add friends" ON public.friends;
DROP POLICY IF EXISTS "Users can remove friends" ON public.friends;

CREATE POLICY "Users can see their own friends"
  ON public.friends
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT auth.uid()) = friend_id
  );

-- Transitional policy for already-published clients. Remove in stage two,
-- after adoption of accept_friend_request(uuid) is high enough.
CREATE POLICY "Users can add friends"
  ON public.friends
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR (SELECT auth.uid()) = friend_id
  );

CREATE POLICY "Users can remove friends"
  ON public.friends
  FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT auth.uid()) = friend_id
  );

DROP POLICY IF EXISTS "Users can read own entries" ON public.game_entries;
DROP POLICY IF EXISTS "Friends can view public entries" ON public.game_entries;
DROP POLICY IF EXISTS "Users can insert own entries" ON public.game_entries;
DROP POLICY IF EXISTS "Users can update own entries" ON public.game_entries;
DROP POLICY IF EXISTS "Users can delete own entries" ON public.game_entries;

CREATE POLICY "Users and friends can read permitted entries"
  ON public.game_entries
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR (
      is_public IS TRUE
      AND EXISTS (
        SELECT 1
        FROM public.friends
        WHERE friends.user_id = (SELECT auth.uid())
          AND friends.friend_id = game_entries.user_id
      )
    )
  );

CREATE POLICY "Users can insert own entries"
  ON public.game_entries
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own entries"
  ON public.game_entries
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own entries"
  ON public.game_entries
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Data integrity. The production data was checked for violations before these
-- constraints were authored. NOT VALID avoids a long validation lock, then an
-- explicit validation proves all existing rows satisfy each rule.
-- ---------------------------------------------------------------------------

ALTER TABLE public.friend_requests
  ALTER COLUMN sender_id SET NOT NULL,
  ALTER COLUMN receiver_id SET NOT NULL,
  ALTER COLUMN status SET NOT NULL;

ALTER TABLE public.friend_requests
  ADD CONSTRAINT friend_requests_no_self_request
    CHECK (sender_id <> receiver_id) NOT VALID,
  ADD CONSTRAINT friend_requests_status_check
    CHECK (status IN ('pending', 'accepted', 'rejected')) NOT VALID;

ALTER TABLE public.friend_requests
  VALIDATE CONSTRAINT friend_requests_no_self_request;
ALTER TABLE public.friend_requests
  VALIDATE CONSTRAINT friend_requests_status_check;

-- Deleting an Auth user now cascades through profiles and the existing child
-- foreign keys, making account deletion atomic at the database level.
ALTER TABLE public.profiles
  DROP CONSTRAINT profiles_id_fkey;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_id_fkey
    FOREIGN KEY (id)
    REFERENCES auth.users(id)
    ON DELETE CASCADE
    NOT VALID;
ALTER TABLE public.profiles
  VALIDATE CONSTRAINT profiles_id_fkey;

ALTER TABLE public.friends
  ADD CONSTRAINT friends_no_self_friend
    CHECK (user_id <> friend_id) NOT VALID;
ALTER TABLE public.friends
  VALIDATE CONSTRAINT friends_no_self_friend;

ALTER TABLE public.game_entries
  ADD CONSTRAINT game_entries_rating_check
    CHECK (personal_rating IS NULL OR personal_rating BETWEEN 1 AND 10) NOT VALID,
  ADD CONSTRAINT game_entries_hours_check
    CHECK (hours_played IS NULL OR hours_played >= 0) NOT VALID,
  ADD CONSTRAINT game_entries_status_check
    CHECK (
      status IN (
        'backlog',
        'playing',
        'playing-social',
        'paused',
        'completed',
        'dropped',
        'wishlist'
      )
    ) NOT VALID;

ALTER TABLE public.game_entries
  VALIDATE CONSTRAINT game_entries_rating_check;
ALTER TABLE public.game_entries
  VALIDATE CONSTRAINT game_entries_hours_check;
ALTER TABLE public.game_entries
  VALIDATE CONSTRAINT game_entries_status_check;

CREATE INDEX IF NOT EXISTS idx_friends_friend_id
  ON public.friends(friend_id);

-- Count at most one rating per user and IGDB game without deleting any source
-- entries. The most recently updated rating wins.
CREATE OR REPLACE VIEW public.community_ranking AS
WITH latest_metadata AS (
  SELECT DISTINCT ON (igdb_id)
    igdb_id,
    title,
    cover_url
  FROM public.game_entries
  WHERE igdb_id IS NOT NULL
  ORDER BY igdb_id, updated_at DESC
), latest_user_rating AS (
  SELECT DISTINCT ON (user_id, igdb_id)
    user_id,
    igdb_id,
    personal_rating
  FROM public.game_entries
  WHERE igdb_id IS NOT NULL
    AND personal_rating IS NOT NULL
  ORDER BY user_id, igdb_id, updated_at DESC, id DESC
)
SELECT
  m.igdb_id,
  m.title,
  m.cover_url,
  ROUND(AVG(r.personal_rating)::numeric, 1) AS avg_rating,
  COUNT(*) AS rating_count,
  RANK() OVER (
    ORDER BY AVG(r.personal_rating) DESC,
             COUNT(*) DESC,
             m.igdb_id ASC
  ) AS rank
FROM latest_user_rating r
JOIN latest_metadata m ON m.igdb_id = r.igdb_id
GROUP BY m.igdb_id, m.title, m.cover_url
HAVING COUNT(*) >= 3;

-- Replace the HTTP cron call (and its leaked bearer secret) with an entirely
-- in-database snapshot. This keeps the same schedule and output table.
DO $do$
DECLARE
  v_job_id bigint;
  v_command text := $cron$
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

-- ---------------------------------------------------------------------------
-- Least-privilege Data API grants. Existing service_role access is untouched.
-- ---------------------------------------------------------------------------

REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
REVOKE ALL ON TABLE public.game_entries FROM anon, authenticated;
REVOKE ALL ON TABLE public.friend_requests FROM anon, authenticated;
REVOKE ALL ON TABLE public.friends FROM anon, authenticated;
REVOKE ALL ON TABLE public.community_rank_snapshots FROM anon, authenticated;
REVOKE ALL ON TABLE public.community_ranking FROM anon, authenticated;
REVOKE ALL ON TABLE public.community_reviews FROM anon, authenticated;
REVOKE ALL ON TABLE public.wprofiles FROM anon, authenticated;

GRANT SELECT ON TABLE public.profiles TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.game_entries TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.friend_requests TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.friends TO authenticated;
GRANT SELECT ON TABLE public.community_rank_snapshots TO anon, authenticated;
GRANT SELECT ON TABLE public.community_ranking TO anon, authenticated;
GRANT SELECT ON TABLE public.community_reviews TO anon, authenticated;

-- New tables/functions must be deliberately exposed. This also prepares the
-- project for Supabase's October 2026 Data API default-privilege change.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
