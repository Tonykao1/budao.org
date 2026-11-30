-- Private relay inbox. Apply only to the dedicated media database after review.
CREATE TABLE IF NOT EXISTS tent_media_relay_batches (
 id uuid PRIMARY KEY,
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
 location text NOT NULL CHECK (length(location) BETWEEN 1 AND 100),
 activity_date date NOT NULL,
 expected_count integer NOT NULL CHECK (expected_count BETWEEN 1 AND 8),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 claimed_album_id uuid UNIQUE REFERENCES tent_media_albums(id),
 claimed_by text,
 CHECK ((claimed_album_id IS NULL) = (claimed_by IS NULL))
);
CREATE TABLE IF NOT EXISTS tent_media_relay_items (
 batch_id uuid NOT NULL REFERENCES tent_media_relay_batches(id),
 position integer NOT NULL CHECK (position BETWEEN 0 AND 7),
 sha256 char(64) NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
 alt text NOT NULL CHECK (length(alt) BETWEEN 1 AND 150),
 caption text NOT NULL CHECK (length(caption) BETWEEN 1 AND 180),
 payload bytea NOT NULL CHECK (octet_length(payload) BETWEEN 1 AND 2097152),
 PRIMARY KEY(batch_id,position),
 UNIQUE(batch_id,sha256),
 CHECK (sha256=encode(pg_catalog.sha256(payload),'hex'))
);
REVOKE ALL ON tent_media_relay_batches,tent_media_relay_items FROM PUBLIC;
