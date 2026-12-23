-- BUDAO Christmas 2026: one inbox card and independent consent-scoped receipt per resident.
CREATE TABLE IF NOT EXISTS public.pasture_christmas_2026 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL UNIQUE REFERENCES public.pasture_users(id) ON DELETE CASCADE,
 inbox_at timestamptz NOT NULL DEFAULT now(),
 email_state text NOT NULL DEFAULT 'WAITING' CHECK (email_state IN ('WAITING','CLAIMED','SENT','CANCELLED','UNCERTAIN')),
 consent_event_id uuid REFERENCES public.pasture_mail_consent_events(id) ON DELETE SET NULL,
 delivery_locale text CHECK (delivery_locale IN ('zh-Hans','zh-Hant','en','ja','es','ko')),
 unsubscribe_hash text UNIQUE,
 claimed_at timestamptz,
 sent_at timestamptz,
 provider_id text,
 provider_event text,
 provider_checked_at timestamptz
);
