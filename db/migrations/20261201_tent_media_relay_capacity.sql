-- Increase the bounded private relay from 8 to 12 photos.
-- Replaces only two check constraints atomically; preserves all tables and data.
ALTER TABLE tent_media_relay_batches
  DROP CONSTRAINT tent_media_relay_batches_expected_count_check,
  ADD CONSTRAINT tent_media_relay_batches_expected_count_check CHECK (expected_count BETWEEN 1 AND 12);
ALTER TABLE tent_media_relay_items
  DROP CONSTRAINT tent_media_relay_items_position_check,
  ADD CONSTRAINT tent_media_relay_items_position_check CHECK (position BETWEEN 0 AND 11);
