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
  created_at timestamptz NOT NULL DEFAULT now(),
  challenge_day date NOT NULL DEFAULT ((now() AT TIME ZONE 'UTC')::date)
);

CREATE INDEX IF NOT EXISTS arena_score_events_verified_created_idx
  ON arena_score_events (created_at DESC, player_id)
  WHERE verified = true;

CREATE INDEX IF NOT EXISTS arena_score_events_player_idx
  ON arena_score_events (player_id, created_at DESC);

CREATE INDEX IF NOT EXISTS arena_players_country_idx
  ON arena_players (country_code, status);

-- Private guest sessions use hashed random bearer tokens; raw tokens exist only in HttpOnly cookies.
CREATE TABLE IF NOT EXISTS arena_sessions (
  token_hash char(64) PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES arena_players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS arena_sessions_expiry_idx ON arena_sessions (expires_at);

-- Challenge questions and answer keys are stored server-side. The answer key is never sent to clients.
CREATE TABLE IF NOT EXISTS arena_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES arena_players(id) ON DELETE CASCADE,
  question_payload jsonb NOT NULL,
  answer_key jsonb NOT NULL,
  points integer NOT NULL DEFAULT 0 CHECK (points BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS arena_attempts_player_created_idx
  ON arena_attempts (player_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS arena_one_verified_score_per_player_day_idx
  ON arena_score_events (player_id, challenge_day)
  WHERE verified = true;

-- Private Global Arena question bank. Correct option IDs are stored only in Neon.
CREATE TABLE IF NOT EXISTS arena_question_bank (
  id text PRIMARY KEY,
  category varchar(32) NOT NULL,
  prompt_en text NOT NULL,
  prompt_ar text NOT NULL,
  choices jsonb NOT NULL,
  answer_id char(1) NOT NULL CHECK (answer_id IN ('a','b','c','d')),
  reference text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS arena_question_bank_active_idx
  ON arena_question_bank (active, category);
