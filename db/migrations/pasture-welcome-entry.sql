-- PS-07 foundation. Additive, no backfill, no sending, no subscription changes.
CREATE TABLE IF NOT EXISTS public.pasture_welcome_permissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL UNIQUE REFERENCES public.pasture_users(id) ON DELETE CASCADE,
 source text NOT NULL CHECK(source IN ('ENTRY_CHECKBOX','LEGACY_ONE_TIME')),
 notice_version text NOT NULL CHECK(notice_version='welcome-entry-v1'),
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);
