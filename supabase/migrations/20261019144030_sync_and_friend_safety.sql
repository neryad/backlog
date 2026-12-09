CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

-- Preserve fields needed for a lossless local restore.
ALTER TABLE public.game_entries
  ADD COLUMN IF NOT EXISTS summary text,
  ADD COLUMN IF NOT EXISTS release_year integer,
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

-- Older devices must never overwrite a change made by a newer device.
CREATE OR REPLACE FUNCTION private.keep_newer_game_entry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF OLD.updated_at IS NOT NULL
     AND NEW.updated_at IS NOT NULL
     AND NEW.updated_at < OLD.updated_at THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.keep_newer_game_entry() FROM PUBLIC;

DROP TRIGGER IF EXISTS keep_newer_game_entry ON public.game_entries;
CREATE TRIGGER keep_newer_game_entry
BEFORE UPDATE ON public.game_entries
FOR EACH ROW
EXECUTE FUNCTION private.keep_newer_game_entry();

-- A friendship is stored as two directed rows. Deleting either side removes
-- the mirror in the same transaction, including for older app versions.
CREATE OR REPLACE FUNCTION private.remove_friend_mirror()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.friends
  WHERE user_id = OLD.friend_id
    AND friend_id = OLD.user_id;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION private.remove_friend_mirror() FROM PUBLIC;

DROP TRIGGER IF EXISTS remove_friend_mirror ON public.friends;
CREATE TRIGGER remove_friend_mirror
AFTER DELETE ON public.friends
FOR EACH ROW
EXECUTE FUNCTION private.remove_friend_mirror();
