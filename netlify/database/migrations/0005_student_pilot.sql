CREATE TABLE signal_student_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  role text NOT NULL,
  location text NOT NULL,
  availability text NOT NULL,
  skills text NOT NULL,
  matches jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

CREATE TABLE signal_student_request_limits (
  identity_hash text NOT NULL,
  window_start timestamptz NOT NULL,
  submissions integer NOT NULL,
  PRIMARY KEY (identity_hash, window_start)
);
