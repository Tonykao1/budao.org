CREATE TABLE IF NOT EXISTS tent_account_security (
 username text PRIMARY KEY,
 subject text NOT NULL,
 password_hash text,
 generation integer NOT NULL DEFAULT 0,
 legacy_blocked boolean NOT NULL DEFAULT false,
 changed_at timestamptz,
 window_start timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0,
 CHECK (password_hash IS NULL OR generation>0)
);
CREATE TABLE IF NOT EXISTS tent_account_sessions (
 id uuid PRIMARY KEY,
 username text NOT NULL REFERENCES tent_account_security(username),
 generation integer NOT NULL,
 device text NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS tent_account_sessions_live ON tent_account_sessions(username,expires_at) WHERE revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS tent_account_approvals (
 id uuid PRIMARY KEY,
 username text NOT NULL REFERENCES tent_account_security(username),
 session_id uuid NOT NULL REFERENCES tent_account_sessions(id),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
 approved_at timestamptz,
 used_at timestamptz
);
