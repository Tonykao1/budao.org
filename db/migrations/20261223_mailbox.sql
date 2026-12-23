CREATE TABLE IF NOT EXISTS pasture_inbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 batch uuid NOT NULL,
 resident uuid NOT NULL REFERENCES pasture_users(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('card','news','holiday','care','walk','growth','future','reply')),
 payload text,
 parent uuid REFERENCES pasture_inbox(id) ON DELETE SET NULL,
 created timestamptz NOT NULL DEFAULT now(),
 delivery timestamptz NOT NULL DEFAULT now(),
 opened timestamptz,
 starred boolean NOT NULL DEFAULT false,
 cancelled timestamptz,
 CHECK(payload IS NOT NULL OR kind='card'),
 UNIQUE(batch,resident)
);
CREATE INDEX IF NOT EXISTS pasture_inbox_resident ON pasture_inbox(resident,delivery DESC) WHERE cancelled IS NULL;
CREATE INDEX IF NOT EXISTS pasture_inbox_reply ON pasture_inbox(delivery DESC) WHERE kind='reply';
CREATE TABLE IF NOT EXISTS pasture_mail_drafts (
 owner_key text NOT NULL, id uuid NOT NULL, payload text NOT NULL,
 changed timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_key,id)
);
INSERT INTO pasture_inbox(batch,resident,kind,delivery,created)
SELECT '20261225-0000-4000-8000-000000000001',user_id,'card',inbox_at,inbox_at
FROM pasture_christmas_2026 WHERE inbox_at IS NOT NULL ON CONFLICT DO NOTHING;
