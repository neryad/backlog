CREATE TABLE IF NOT EXISTS public.game_entry_deletions (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_id text NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, entry_id)
);

ALTER TABLE public.game_entry_deletions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own entry deletions"
  ON public.game_entry_deletions;
CREATE POLICY "Users can read own entry deletions"
  ON public.game_entry_deletions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can create own entry deletions"
  ON public.game_entry_deletions;
CREATE POLICY "Users can create own entry deletions"
  ON public.game_entry_deletions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own entry deletions"
  ON public.game_entry_deletions;
CREATE POLICY "Users can update own entry deletions"
  ON public.game_entry_deletions
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own entry deletions"
  ON public.game_entry_deletions;
CREATE POLICY "Users can delete own entry deletions"
  ON public.game_entry_deletions
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.game_entry_deletions TO authenticated;

CREATE INDEX IF NOT EXISTS idx_game_entry_deletions_user_deleted
  ON public.game_entry_deletions (user_id, deleted_at DESC);

-- A stale device must not recreate an entry after another device deleted it.
CREATE OR REPLACE FUNCTION private.reject_deleted_game_entry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.game_entry_deletions d
    WHERE d.user_id = NEW.user_id
      AND d.entry_id = NEW.id
  ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.reject_deleted_game_entry() FROM PUBLIC;

DROP TRIGGER IF EXISTS reject_deleted_game_entry ON public.game_entries;
CREATE TRIGGER reject_deleted_game_entry
BEFORE INSERT OR UPDATE ON public.game_entries
FOR EACH ROW
EXECUTE FUNCTION private.reject_deleted_game_entry();
