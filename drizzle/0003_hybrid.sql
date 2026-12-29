CREATE TABLE hybrid_turn (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL,
  sid TEXT NOT NULL,
  run_id TEXT NOT NULL,
  step INTEGER NOT NULL CHECK(step IN (1,2,3)),
  id TEXT NOT NULL UNIQUE,
  next_id TEXT UNIQUE,
  event_id TEXT UNIQUE,
  http INTEGER,
  created_ms INTEGER NOT NULL,
  delivered_ms INTEGER,
  first_read_ms INTEGER,
  reply_ms INTEGER,
  display_ms INTEGER,
  wait_ms INTEGER,
  wait_calls INTEGER NOT NULL DEFAULT 0,
  closed_ms INTEGER,
  question TEXT NOT NULL,
  ticket TEXT NOT NULL,
  reply_id TEXT,
  answer TEXT,
  witness_hash TEXT,
  UNIQUE(owner,run_id,step),
  UNIQUE(owner,reply_id)
);
--> statement-breakpoint
CREATE INDEX hybrid_recent ON hybrid_turn(owner,seq);
