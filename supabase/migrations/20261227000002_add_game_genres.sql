ALTER TABLE public.game_entries
ADD COLUMN IF NOT EXISTS game_genres text[] NOT NULL DEFAULT '{}';
