-- Apply on isolated synthetic database first. Existing users remain unsubscribed.
CREATE TABLE IF NOT EXISTS public.pasture_mail_preferences (
 user_id uuid PRIMARY KEY REFERENCES public.pasture_users(id) ON DELETE CASCADE,
 subscribed boolean NOT NULL DEFAULT false,
 consent_version text NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.pasture_mail_consent_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.pasture_users(id) ON DELETE CASCADE,
 subscribed boolean NOT NULL,
 consent_version text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pasture_mail_consent_user_idx ON public.pasture_mail_consent_events(user_id,created_at DESC);
