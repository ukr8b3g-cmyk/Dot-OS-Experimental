CREATE TABLE desk_revision (
  request_id TEXT PRIMARY KEY NOT NULL REFERENCES d5_turn(id),
  owner TEXT NOT NULL,
  note_id TEXT NOT NULL,
  title TEXT NOT NULL,
  base_rev INTEGER NOT NULL CHECK(base_rev > 0),
  before_body TEXT NOT NULL,
  after_body TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  applied_ms INTEGER,
  restored_ms INTEGER,
  action_token TEXT,
  CHECK(before_body <> after_body),
  CHECK(restored_ms IS NULL OR applied_ms IS NOT NULL),
  FOREIGN KEY(owner,note_id) REFERENCES desk_item(owner,id)
);
--> statement-breakpoint
CREATE INDEX desk_revision_history ON desk_revision(owner,note_id,created_ms DESC);
