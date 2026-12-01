-- Apply after pasture-mail-consent.sql. No backfill or automatic opt-in.
ALTER TABLE public.pasture_mail_preferences ADD COLUMN IF NOT EXISTS consent_event_id uuid;
-- No existing residents are queued. Apply only after isolated integration review.
CREATE TABLE IF NOT EXISTS public.pasture_letter_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.pasture_users(id) ON DELETE CASCADE,
 letter_key text NOT NULL CHECK(letter_key='welcome-v1'),
 consent_event_id uuid NOT NULL REFERENCES public.pasture_mail_consent_events(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'QUEUED' CHECK(state IN ('QUEUED','CLAIMED','SENT','CANCELLED','UNCERTAIN')),
 unsubscribe_hash text UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 claimed_at timestamptz,
 sent_at timestamptz,
 UNIQUE(user_id,letter_key)
);
CREATE INDEX IF NOT EXISTS pasture_letter_outbox_queue_idx ON public.pasture_letter_outbox(state,created_at);

-- Provider receipt contains no plaintext address. SENT means accepted, not delivered.
ALTER TABLE public.pasture_letter_outbox ADD COLUMN IF NOT EXISTS provider_id text;
ALTER TABLE public.pasture_letter_outbox ADD COLUMN IF NOT EXISTS provider_event text;
ALTER TABLE public.pasture_letter_outbox ADD COLUMN IF NOT EXISTS provider_checked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS pasture_letter_provider_idx ON public.pasture_letter_outbox(provider_id) WHERE provider_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.pasture_letter_daily_budget (
 day date PRIMARY KEY, attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 5)
);
