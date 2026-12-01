-- MY GRASS CLOUD phase 1. MANUAL MIGRATION, NOT included in build/deploy.
-- Apply only to a synthetic isolated database first, after storage-region/legal review.
-- Never use production user recordings for a migration test.
CREATE TABLE IF NOT EXISTS my_grass_cloud_vaults (
  owner_id uuid PRIMARY KEY REFERENCES pasture_users(id) ON DELETE CASCADE,
  salt_b64 text NOT NULL CHECK (length(salt_b64)=24),
  verify_nonce_b64 text NOT NULL CHECK (length(verify_nonce_b64)=16),
  verify_ciphertext_b64 text NOT NULL CHECK (octet_length(verify_ciphertext_b64)<=176),
  verify_sha256 text NOT NULL CHECK (verify_sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS my_grass_cloud_records (
  owner_id uuid NOT NULL REFERENCES my_grass_cloud_vaults(owner_id) ON DELETE CASCADE,
  record_id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('folio','insight','manifest')),
  revision integer NOT NULL CHECK(revision BETWEEN 1 AND 1000001),
  nonce_b64 text,
  ciphertext_b64 text,
  sha256 text,
  is_deleted boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id,record_id),
  CONSTRAINT my_grass_cloud_cipher_state CHECK (
    (is_deleted AND nonce_b64 IS NULL AND ciphertext_b64 IS NULL AND sha256 IS NULL)
    OR (NOT is_deleted AND nonce_b64 IS NOT NULL AND length(nonce_b64)=16
      AND ciphertext_b64 IS NOT NULL AND octet_length(ciphertext_b64)<=32800
      AND sha256 ~ '^[a-f0-9]{64}$')
  )
);
CREATE INDEX IF NOT EXISTS my_grass_cloud_records_owner_updated_idx
 ON my_grass_cloud_records(owner_id,updated_at DESC);

-- Hard stop to prevent unbounded per-owner DB growth on the free tier.
-- Serializes inserts per owner before enforcing count. Tombstones count until an
-- approved retention/purge workflow exists; existing data is never auto-evicted.
CREATE OR REPLACE FUNCTION my_grass_cloud_record_cap() RETURNS trigger AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.owner_id::text, 0));
  IF (SELECT count(*) FROM my_grass_cloud_records WHERE owner_id=NEW.owner_id)>=256 THEN
    RAISE EXCEPTION 'my_grass_cloud_record_quota' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS my_grass_cloud_record_cap_insert ON my_grass_cloud_records;
CREATE TRIGGER my_grass_cloud_record_cap_insert
 BEFORE INSERT ON my_grass_cloud_records
 FOR EACH ROW EXECUTE FUNCTION my_grass_cloud_record_cap();

-- Do not GRANT client-side access, expose Neon Data API, or place DB credentials
-- in browsers. Server APIs always scope every read/write by authenticated owner_id.
