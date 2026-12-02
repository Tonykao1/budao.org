-- PS-07 additive schema; no resident is enrolled by migration.
-- Legacy one-time operator scope is NOT resident subscription consent.
CREATE TABLE IF NOT EXISTS public.pasture_welcome_permissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL UNIQUE REFERENCES public.pasture_users(id) ON DELETE CASCADE,
 source text NOT NULL CHECK(source='LEGACY_ONE_TIME'),
 notice_version text NOT NULL CHECK(notice_version='welcome-entry-v1'),
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 scope_reference text NOT NULL
);
ALTER TABLE public.pasture_letter_outbox ADD COLUMN IF NOT EXISTS welcome_permission_id uuid REFERENCES public.pasture_welcome_permissions(id) ON DELETE CASCADE;
ALTER TABLE public.pasture_letter_outbox ALTER COLUMN consent_event_id DROP NOT NULL;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pasture_letter_exactly_one_authority' AND conrelid='public.pasture_letter_outbox'::regclass) THEN
  ALTER TABLE public.pasture_letter_outbox ADD CONSTRAINT pasture_letter_exactly_one_authority
   CHECK (num_nonnulls(consent_event_id,welcome_permission_id)=1);
 END IF;
END $$;
ALTER TABLE public.pasture_mail_consent_events ADD COLUMN IF NOT EXISTS notice_source text;
