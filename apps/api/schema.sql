CREATE TABLE IF NOT EXISTS rd_docs (
  owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, tag TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0), body TEXT NOT NULL, created BIGINT NOT NULL,
  PRIMARY KEY (owner, id, version)
);
CREATE TABLE IF NOT EXISTS rd_jobs (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, request_key TEXT NOT NULL, payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('queued','running','cancel_requested','cancelled','done','failed')),
  revision INTEGER NOT NULL, result TEXT, error TEXT NOT NULL DEFAULT '', created BIGINT NOT NULL,
  lease_until BIGINT NOT NULL DEFAULT 0, token TEXT, usage TEXT NOT NULL DEFAULT 'none',
  attempts INTEGER NOT NULL DEFAULT 0, UNIQUE(owner,request_key), UNIQUE(owner,id)
);
CREATE INDEX IF NOT EXISTS rd_claim ON rd_jobs(status,created);
CREATE TABLE IF NOT EXISTS rd_notes (
  owner TEXT NOT NULL, job TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL, created BIGINT NOT NULL,
  PRIMARY KEY(owner, job), FOREIGN KEY(owner,job) REFERENCES rd_jobs(owner,id)
);
CREATE TABLE IF NOT EXISTS rd_feedback (
  owner TEXT NOT NULL, job TEXT NOT NULL, reason TEXT NOT NULL, created BIGINT NOT NULL,
  PRIMARY KEY(owner,job), FOREIGN KEY(owner,job) REFERENCES rd_jobs(owner,id)
);
