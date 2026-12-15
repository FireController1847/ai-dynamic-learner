-- Preserve published records. Incomplete stages are safely retryable.
DELETE FROM cloud_record_stages;
ALTER TABLE cloud_record_stages ADD COLUMN stored_bytes INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX cloud_one_stage ON cloud_record_stages(account_id);
CREATE INDEX cloud_stage_expiry ON cloud_record_stages(created_at);
ALTER TABLE cloud_records ADD COLUMN changed_at INTEGER NOT NULL DEFAULT 0;
UPDATE cloud_records SET changed_at=unixepoch();
CREATE INDEX cloud_tombstone_expiry ON cloud_records(changed_at) WHERE data IS NULL;
ALTER TABLE cloud_record_heads ADD COLUMN min_revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cloud_record_heads ADD COLUMN legacy_cleanup_after INTEGER NOT NULL DEFAULT 0;
UPDATE cloud_record_heads SET legacy_cleanup_after=unixepoch()+2592000 WHERE legacy_revision>0 AND deleted=0;
CREATE TRIGGER cloud_legacy_retention AFTER INSERT ON cloud_record_heads
WHEN NEW.legacy_digest IS NOT NULL
BEGIN
  UPDATE cloud_record_heads SET legacy_cleanup_after=unixepoch()+2592000 WHERE account_id=NEW.account_id;
END;
CREATE TABLE cloud_sync_usage (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  stored_bytes INTEGER NOT NULL DEFAULT 0,
  live_count INTEGER NOT NULL DEFAULT 0,
  row_count INTEGER NOT NULL DEFAULT 0,
  checked INTEGER NOT NULL DEFAULT 0,
  prior_bytes INTEGER NOT NULL DEFAULT 0,
  prior_live INTEGER NOT NULL DEFAULT 0,
  prior_rows INTEGER NOT NULL DEFAULT 0
);
INSERT INTO cloud_sync_usage(account_id,stored_bytes,live_count,row_count)
SELECT account_id,SUM(data_bytes+length(CAST(record_key AS BLOB))+128),SUM(data IS NOT NULL),COUNT(*)
FROM cloud_records GROUP BY account_id;
CREATE TRIGGER cloud_usage_insert AFTER INSERT ON cloud_records
BEGIN
  INSERT INTO cloud_sync_usage(account_id,stored_bytes,live_count,row_count)
  VALUES(NEW.account_id,NEW.data_bytes+length(CAST(NEW.record_key AS BLOB))+128,NEW.data IS NOT NULL,1)
  ON CONFLICT(account_id) DO UPDATE SET stored_bytes=stored_bytes+excluded.stored_bytes,
    live_count=live_count+excluded.live_count,row_count=row_count+1;
END;
CREATE TRIGGER cloud_usage_update AFTER UPDATE OF data,data_bytes ON cloud_records
BEGIN
  UPDATE cloud_sync_usage SET stored_bytes=stored_bytes+NEW.data_bytes-OLD.data_bytes,
    live_count=live_count+(NEW.data IS NOT NULL)-(OLD.data IS NOT NULL) WHERE account_id=NEW.account_id;
END;
CREATE TRIGGER cloud_usage_delete AFTER DELETE ON cloud_records
BEGIN
  UPDATE cloud_sync_usage SET stored_bytes=stored_bytes-OLD.data_bytes-length(CAST(OLD.record_key AS BLOB))-128,
    live_count=live_count-(OLD.data IS NOT NULL),row_count=row_count-1 WHERE account_id=OLD.account_id;
  UPDATE cloud_record_heads SET min_revision=max(min_revision,OLD.revision)
    WHERE account_id=OLD.account_id AND OLD.data IS NULL;
END;
-- Check final usage in the same transaction as the head CAS and record writes.
CREATE TRIGGER cloud_usage_check BEFORE UPDATE OF checked ON cloud_sync_usage
BEGIN
  SELECT CASE WHEN NEW.stored_bytes>50000000 AND NEW.stored_bytes>NEW.prior_bytes THEN RAISE(ABORT,'DL_WORKSPACE_BYTES')
              WHEN NEW.live_count>50000 AND NEW.live_count>NEW.prior_live THEN RAISE(ABORT,'DL_WORKSPACE_COUNT')
              WHEN NEW.row_count>100000 AND NEW.row_count>NEW.prior_rows THEN RAISE(ABORT,'DL_WORKSPACE_ROWS') END;
END;
CREATE TRIGGER cloud_stage_single BEFORE INSERT ON cloud_record_stages
WHEN EXISTS(SELECT 1 FROM cloud_record_stages WHERE account_id=NEW.account_id AND batch_id<>NEW.batch_id)
BEGIN
  SELECT RAISE(ABORT,'DL_STAGE_BUSY');
END;
CREATE TRIGGER cloud_stage_bytes AFTER INSERT ON cloud_record_stage_rows
BEGIN
  UPDATE cloud_record_stages SET stored_bytes=stored_bytes+NEW.data_bytes+length(CAST(NEW.record_key AS BLOB))+128
    WHERE account_id=NEW.account_id AND batch_id=NEW.batch_id;
  SELECT CASE WHEN (SELECT stored_bytes FROM cloud_record_stages WHERE account_id=NEW.account_id AND batch_id=NEW.batch_id)>50000000
    THEN RAISE(ABORT,'DL_STAGE_BYTES') END;
END;
CREATE TABLE cloud_upload_budget (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  day INTEGER NOT NULL,
  bytes INTEGER NOT NULL
);
CREATE INDEX cloud_upload_budget_day ON cloud_upload_budget(day);
CREATE TRIGGER cloud_record_time_insert AFTER INSERT ON cloud_records
BEGIN
  UPDATE cloud_records SET changed_at=unixepoch() WHERE account_id=NEW.account_id AND record_key=NEW.record_key;
END;
