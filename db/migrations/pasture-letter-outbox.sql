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
