-- Operational grant migration: dedicated media database only.
-- The application role already exists. Never apply this file to unrelated databases.
-- Default privileges may have granted more than needed; explicitly remove them.
REVOKE ALL ON tent_media_relay_batches,tent_media_relay_items FROM PUBLIC;
REVOKE ALL ON tent_media_relay_batches,tent_media_relay_items FROM tent_media_app;
GRANT SELECT ON tent_media_relay_batches,tent_media_relay_items TO tent_media_app;
GRANT UPDATE (claimed_album_id,claimed_by) ON tent_media_relay_batches TO tent_media_app;
GRANT DELETE ON tent_media_relay_items TO tent_media_app;
