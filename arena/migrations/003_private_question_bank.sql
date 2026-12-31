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
