-- Additive migration. Legacy snapshots remain readable for conversion/recovery.
-- A v2 head is created only when its initial record batch is atomically published.
CREATE TABLE cloud_sync_preferences (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  automatic INTEGER NOT NULL DEFAULT 0 CHECK(automatic IN (0,1))
);
CREATE TABLE cloud_record_heads (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK(revision > 0),
  digest TEXT NOT NULL,
  last_batch TEXT NOT NULL,
  write_token TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  legacy_revision INTEGER NOT NULL DEFAULT 0,
  legacy_digest TEXT,
  migration_digest TEXT
);
CREATE TABLE cloud_records (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  record_key TEXT NOT NULL,
  collection TEXT NOT NULL,
  revision INTEGER NOT NULL,
  digest TEXT,
  data TEXT,
  data_bytes INTEGER NOT NULL,
  PRIMARY KEY(account_id,record_key),
  CHECK((data IS NULL AND digest IS NULL AND data_bytes=0) OR
        (data IS NOT NULL AND digest IS NOT NULL AND data_bytes>0))
);
CREATE INDEX cloud_records_changes ON cloud_records(account_id,revision,record_key);
CREATE TABLE cloud_record_stages (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL,
  expected_revision INTEGER NOT NULL,
  digest TEXT NOT NULL,
  record_count INTEGER NOT NULL,
  legacy_digest TEXT,
  stored_count INTEGER NOT NULL DEFAULT 0,
  automatic INTEGER NOT NULL CHECK(automatic IN (0,1)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(account_id,batch_id)
);
CREATE TABLE cloud_record_stage_rows (
  account_id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  record_key TEXT NOT NULL,
  collection TEXT NOT NULL,
  digest TEXT,
  data TEXT,
  data_bytes INTEGER NOT NULL,
  PRIMARY KEY(account_id,batch_id,record_key),
  FOREIGN KEY(account_id,batch_id) REFERENCES cloud_record_stages(account_id,batch_id) ON DELETE CASCADE
);
-- Prevent old tabs from publishing stale v1 heads after v2 conversion, including
-- a v1 upload that started before conversion. Existing snapshots are retained.
CREATE TRIGGER cloud_sync_legacy_frozen BEFORE UPDATE OF revision ON cloud_sync_heads
WHEN EXISTS (SELECT 1 FROM cloud_record_heads WHERE account_id=OLD.account_id)
BEGIN
  SELECT RAISE(ABORT,'Cloud synchronization was upgraded; reload the application');
END;

-- A staging client cannot exceed the declared record count, even across calls.
CREATE TRIGGER cloud_record_stage_count BEFORE INSERT ON cloud_record_stage_rows
WHEN NOT EXISTS (SELECT 1 FROM cloud_record_stage_rows WHERE account_id=NEW.account_id AND batch_id=NEW.batch_id AND record_key=NEW.record_key)
 AND (SELECT stored_count FROM cloud_record_stages WHERE account_id=NEW.account_id AND batch_id=NEW.batch_id)
 >= (SELECT record_count FROM cloud_record_stages WHERE account_id=NEW.account_id AND batch_id=NEW.batch_id)
BEGIN
 SELECT RAISE(ABORT,'Staged record count exceeded');
END;
CREATE TRIGGER cloud_record_stage_added AFTER INSERT ON cloud_record_stage_rows
BEGIN
 UPDATE cloud_record_stages SET stored_count=stored_count+1 WHERE account_id=NEW.account_id AND batch_id=NEW.batch_id;
END;
