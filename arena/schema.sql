-- UMMAH QUEST Global Arena foundation
-- Run only after DATABASE_URL has been securely configured.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS arena_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject text NOT NULL UNIQUE,
  display_name varchar(24) NOT NULL CHECK (char_length(display_name) BETWEEN 3 AND 24),
  country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS arena_score_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES arena_players(id) ON DELETE CASCADE,
  challenge_id text NOT NULL,
  points integer NOT NULL CHECK (points BETWEEN 0 AND 10000),
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS arena_score_events_verified_created_idx
  ON arena_score_events (created_at DESC, player_id)
  WHERE verified = true;

CREATE INDEX IF NOT EXISTS arena_score_events_player_idx
  ON arena_score_events (player_id, created_at DESC);

CREATE INDEX IF NOT EXISTS arena_players_country_idx
  ON arena_players (country_code, status);
