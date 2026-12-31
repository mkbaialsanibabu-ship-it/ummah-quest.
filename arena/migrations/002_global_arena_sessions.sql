-- UMMAH QUEST Global Arena: guest sessions and server-verified attempts.
-- Safe additive migration; existing player and score rows are preserved.
CREATE TABLE IF NOT EXISTS arena_sessions (
  token_hash char(64) PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES arena_players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS arena_sessions_expiry_idx ON arena_sessions (expires_at);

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
