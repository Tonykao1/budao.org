-- Apply only after review on the intended database. No existing rows changed.
CREATE TABLE IF NOT EXISTS public.pasture_steward_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 operator_id text NOT NULL,
 resident_id uuid NOT NULL,
 action text NOT NULL CHECK(action='REVEAL_EMAIL'),
 purpose text NOT NULL CHECK(purpose IN ('account_support','account_security')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pasture_steward_audit_created_idx ON public.pasture_steward_audit(created_at DESC);
