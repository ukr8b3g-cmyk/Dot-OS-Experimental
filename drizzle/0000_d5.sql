CREATE TABLE d5_log (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  at_ms INTEGER NOT NULL,
  action TEXT NOT NULL,
  status TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE d5_subscription (
  owner TEXT PRIMARY KEY NOT NULL,
  sid TEXT NOT NULL UNIQUE,
  ciphertext TEXT NOT NULL,
  verified_ms INTEGER NOT NULL,
  expires_ms INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE d5_trial (
  owner TEXT PRIMARY KEY NOT NULL,
  id TEXT NOT NULL UNIQUE,
  sid TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  created_ms INTEGER NOT NULL,
  question TEXT NOT NULL,
  ticket TEXT NOT NULL,
  http INTEGER,
  delivered_ms INTEGER,
  first_read_ms INTEGER,
  reply_ms INTEGER,
  answer TEXT,
  passphrase TEXT,
  reply_id TEXT,
  display_ms INTEGER
);
