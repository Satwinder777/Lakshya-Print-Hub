CREATE TABLE IF NOT EXISTS sync_snapshots (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  storage TEXT NOT NULL DEFAULT 'd1',
  byte_size INTEGER NOT NULL DEFAULT 0,
  checksum TEXT,
  device_label TEXT,
  r2_key TEXT,
  chunk_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sync_snapshots_created ON sync_snapshots(created_at DESC);

CREATE TABLE IF NOT EXISTS sync_chunks (
  snapshot_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (snapshot_id, chunk_index),
  FOREIGN KEY (snapshot_id) REFERENCES sync_snapshots(id) ON DELETE CASCADE
);
