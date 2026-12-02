-- MY GRASS CLOUD audio: isolated migration, DO NOT auto-apply.
-- No production database connection or object-storage configuration is part of the build.
CREATE TABLE IF NOT EXISTS my_grass_cloud_audio_parts (
  owner_id uuid NOT NULL REFERENCES my_grass_cloud_vaults(owner_id) ON DELETE CASCADE,
  audio_id uuid NOT NULL,
  part_index smallint NOT NULL CHECK(part_index BETWEEN 0 AND 15),
  cipher_sha256 text NOT NULL CHECK(cipher_sha256 ~ '^[a-f0-9]{64}$'),
  size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 17 AND 2097168),
  verified boolean NOT NULL DEFAULT false,
  reserved_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  PRIMARY KEY(owner_id,audio_id,part_index),
  CONSTRAINT my_grass_verified_timestamp CHECK(NOT verified OR verified_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS my_grass_cloud_audio_parts_owner_idx
 ON my_grass_cloud_audio_parts(owner_id,reserved_at);

-- Conservative cap: max 40MiB reserved encrypted parts per owner,
-- max 512MiB globally. Pending reservations also count; no silent eviction.
CREATE OR REPLACE FUNCTION my_grass_cloud_audio_reserve_guard() RETURNS trigger AS $$
DECLARE
 total_bytes bigint;
 owner_bytes bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('my-grass-cloud-audio-quota-v1',0));
  IF EXISTS (
    SELECT 1 FROM my_grass_cloud_audio_parts
    WHERE owner_id=NEW.owner_id AND audio_id=NEW.audio_id AND part_index=NEW.part_index
  ) THEN RETURN NEW; END IF;
  SELECT COALESCE(sum(size_bytes),0) INTO owner_bytes
    FROM my_grass_cloud_audio_parts WHERE owner_id=NEW.owner_id;
  IF owner_bytes + NEW.size_bytes > 40*1024*1024 THEN
    RAISE EXCEPTION 'my_grass_audio_owner_quota' USING ERRCODE='23514';
  END IF;
  SELECT COALESCE(sum(size_bytes),0) INTO total_bytes FROM my_grass_cloud_audio_parts;
  IF total_bytes + NEW.size_bytes > 512*1024*1024 THEN
    RAISE EXCEPTION 'my_grass_audio_global_quota' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS my_grass_cloud_audio_part_limit ON my_grass_cloud_audio_parts;
CREATE TRIGGER my_grass_cloud_audio_part_limit
 BEFORE INSERT ON my_grass_cloud_audio_parts
 FOR EACH ROW EXECUTE FUNCTION my_grass_cloud_audio_reserve_guard();

-- A second conservative cap for all signed R2 operations, including attempts.
-- Each issued URL is still reusable until expiry: this is a safety circuit,
-- NOT a contractual zero-charge guarantee, and must be complemented by controls.
CREATE TABLE IF NOT EXISTS my_grass_cloud_r2_ops (
 month_start date PRIMARY KEY,
 reserved_count integer NOT NULL DEFAULT 0 CHECK(reserved_count BETWEEN 0 AND 100000)
);
-- No public SQL grants. Run migrations manually on isolated test DB first.
