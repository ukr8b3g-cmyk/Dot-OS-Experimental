CREATE TABLE desk_item (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('note','folder')),
  parent TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  star INTEGER NOT NULL CHECK(star IN (0,1)),
  trash INTEGER NOT NULL CHECK(trash IN (0,1)),
  rev INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY(owner,id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX desk_names ON desk_item(owner,parent,title COLLATE NOCASE) WHERE trash=0;
