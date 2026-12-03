-- Phase 06A. Additive, isolated editorial drafts. No resident data.
CREATE TABLE IF NOT EXISTS grotto_treasury_drafts (
 id uuid PRIMARY KEY,
 content jsonb NOT NULL CHECK (jsonb_typeof(content)='object'),
 state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','submitted','approved')),
 revision integer NOT NULL DEFAULT 1 CHECK (revision>0),
 created_by text NOT NULL,
 updated_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 approved_by text,
 approved_at timestamptz,
 CHECK ((state='approved')=(approved_at IS NOT NULL AND approved_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS grotto_treasury_drafts_updated_idx ON grotto_treasury_drafts(updated_at DESC);
