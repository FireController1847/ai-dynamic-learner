-- Separate additive migration; never rewrite an applied migration.
CREATE TABLE account_delete_challenges (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL REFERENCES auth_sessions(token_hash) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
ALTER TABLE cloud_record_heads ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1));
-- Reject delayed staging requests after the reset has advanced the head.
CREATE TRIGGER cloud_record_stage_revision BEFORE INSERT ON cloud_record_stages
WHEN EXISTS (SELECT 1 FROM cloud_record_heads WHERE account_id=NEW.account_id AND revision<>NEW.expected_revision)
BEGIN
  SELECT RAISE(ABORT,'Cloud revision changed');
END;
CREATE TRIGGER cloud_legacy_upload_frozen BEFORE INSERT ON cloud_sync_uploads
WHEN EXISTS (SELECT 1 FROM cloud_record_heads WHERE account_id=NEW.account_id)
BEGIN
  SELECT RAISE(ABORT,'Cloud synchronization was upgraded');
END;
