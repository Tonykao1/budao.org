-- My Grass Public Commons / Preview-only database, schema v1.
-- Apply ONLY to a newly created, EMPTY Neon project: budao-pasture-commons-preview.
-- Never apply to the identity database or budao.org production database.
-- Application connections use a scoped read_write role, not the database owner.
BEGIN;
CREATE TABLE IF NOT EXISTS pasture_commons_schema_version (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton = true),
  version integer NOT NULL CHECK (version = 1),
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pasture_audio_receipts_v1 (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  audio_id text NOT NULL CHECK (length(audio_id) BETWEEN 1 AND 200),
  entry_id text NOT NULL CHECK (length(entry_id) BETWEEN 1 AND 120),
  reference text NOT NULL CHECK (length(reference) BETWEEN 1 AND 96),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  journey_digest text NOT NULL CHECK (journey_digest ~ '^[0-9a-f]{64}$'),
  bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 2097152),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id,audio_id,sha256,entry_id,journey_digest)
);
CREATE INDEX IF NOT EXISTS pasture_receipt_owner_entry_v1
  ON pasture_audio_receipts_v1 (owner_id,entry_id,created_at DESC);
CREATE TABLE IF NOT EXISTS pasture_commons_v1 (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('reading','insight')),
  entry_id text NOT NULL CHECK (length(entry_id) BETWEEN 1 AND 120),
  audio_id text NOT NULL CHECK (length(audio_id) BETWEEN 1 AND 200),
  scripture_reference text NOT NULL CHECK (length(scripture_reference) BETWEEN 1 AND 96),
  translation text NOT NULL DEFAULT '' CHECK (length(translation) <= 64),
  voice text NOT NULL CHECK (voice IN ('SPOKEN','SILENT','NONE')),
  public_text text NOT NULL DEFAULT '',
  audio_data bytea,
  audio_mime text,
  audio_size integer CHECK (audio_size BETWEEN 1 AND 2097152),
  consent_version text NOT NULL CHECK (consent_version='v1'),
  status text NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED','WITHDRAWN')),
  created_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  UNIQUE(owner_id,entry_id),
  CHECK (
    status='WITHDRAWN' OR
    (kind='reading' AND public_text='' AND
      ((voice='SILENT' AND audio_data IS NULL AND audio_mime IS NULL AND audio_size IS NULL)
        OR (voice='SPOKEN' AND audio_data IS NOT NULL AND audio_mime='audio/wav'
            AND audio_size=octet_length(audio_data))))
    OR
    (kind='insight' AND voice='NONE' AND length(public_text) BETWEEN 1 AND 80
      AND audio_data IS NULL AND audio_mime IS NULL AND audio_size IS NULL)
  ),
  CHECK (status='PUBLISHED' OR (withdrawn_at IS NOT NULL AND audio_data IS NULL AND public_text=''))
);
CREATE INDEX IF NOT EXISTS pasture_commons_public_ref_v1
  ON pasture_commons_v1 (scripture_reference,kind,created_at DESC)
  WHERE status='PUBLISHED';
CREATE INDEX IF NOT EXISTS pasture_commons_recent_public_v1
  ON pasture_commons_v1 (kind,created_at DESC)
  WHERE status='PUBLISHED';
INSERT INTO pasture_commons_schema_version(singleton,version)
 VALUES(true,1) ON CONFLICT (singleton) DO NOTHING;
COMMIT;
