ALTER TABLE livestock DROP CONSTRAINT IF EXISTS livestock_photo_urls_check;
ALTER TABLE livestock ADD CONSTRAINT livestock_photo_urls_check
CHECK (jsonb_typeof(photo_urls) = 'array' AND jsonb_array_length(photo_urls) <= 5);

ALTER TABLE livestock DROP CONSTRAINT IF EXISTS livestock_death_photo_urls_check;
ALTER TABLE livestock ADD CONSTRAINT livestock_death_photo_urls_check
CHECK (jsonb_typeof(death_photo_urls) = 'array' AND jsonb_array_length(death_photo_urls) <= 5);

ALTER TABLE breeding_records DROP CONSTRAINT IF EXISTS breeding_records_photo_urls_check;
ALTER TABLE breeding_records ADD CONSTRAINT breeding_records_photo_urls_check
CHECK (jsonb_typeof(photo_urls) = 'array' AND jsonb_array_length(photo_urls) <= 5);

ALTER TABLE calving_events DROP CONSTRAINT IF EXISTS calving_events_photo_urls_check;
ALTER TABLE calving_events ADD CONSTRAINT calving_events_photo_urls_check
CHECK (jsonb_typeof(photo_urls) = 'array' AND jsonb_array_length(photo_urls) <= 5);
