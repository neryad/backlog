-- game_entries.id is text in production, so tombstone IDs must use text too.
ALTER TABLE public.game_entry_deletions
  ALTER COLUMN entry_id TYPE text USING entry_id::text;
