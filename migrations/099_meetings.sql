CREATE TABLE IF NOT EXISTS mesce_meetings (
  id uuid PRIMARY KEY,
  payload text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
