-- Additive; no changes to existing consent or delivery state.
CREATE TABLE IF NOT EXISTS public.pasture_mail_locale_preferences (
 user_id uuid PRIMARY KEY REFERENCES public.pasture_users(id) ON DELETE CASCADE,
 locale text NOT NULL CHECK(locale IN ('zh-Hans','zh-Hant','en','ja','es','ko')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pasture_letter_outbox ADD COLUMN IF NOT EXISTS delivery_locale text CHECK(delivery_locale IN ('zh-Hans','zh-Hant','en','ja','es','ko'));
