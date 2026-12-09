-- Year, Reviewed: entries table.
-- Applied automatically by Netlify Database on deploy.
-- The application also runs CREATE TABLE IF NOT EXISTS on first use,
-- so the app stays healthy even if this file is ever missed.
CREATE TABLE IF NOT EXISTS entries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  book TEXT NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  category TEXT NOT NULL CHECK (category IN ('work', 'money', 'health', 'people', 'learning', 'wins', 'hard')),
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entries_book_idx ON entries (book, month, id);
