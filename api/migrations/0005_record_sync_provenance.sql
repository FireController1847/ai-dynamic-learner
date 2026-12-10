-- Add migration provenance to databases that already applied 0004.
-- Existing record heads, records and account preferences remain intact.
-- Previously converted heads without provenance retain NULL: clients must
-- resolve legacy links conservatively rather than inventing source digests.
ALTER TABLE cloud_record_heads ADD COLUMN legacy_digest TEXT;
ALTER TABLE cloud_record_heads ADD COLUMN migration_digest TEXT;
ALTER TABLE cloud_record_stages ADD COLUMN legacy_digest TEXT;
