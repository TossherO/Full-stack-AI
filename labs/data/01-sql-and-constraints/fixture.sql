-- 原创虚构夹具。只由已核验test连接执行，同一client保持TEMP表生命周期。
CREATE TEMP TABLE lab_owners (id integer PRIMARY KEY, username text NOT NULL UNIQUE);
CREATE TEMP TABLE lab_documents (
  id integer PRIMARY KEY, owner_id integer NOT NULL REFERENCES lab_owners(id),
  title text NOT NULL, source_url text, created_at timestamptz NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK(version > 0)
);
CREATE TEMP TABLE lab_notes (id integer PRIMARY KEY, document_id integer NOT NULL REFERENCES lab_documents(id), text text NOT NULL);
CREATE TEMP TABLE lab_tags (document_id integer NOT NULL REFERENCES lab_documents(id), tag text NOT NULL, PRIMARY KEY(document_id,tag));
CREATE TEMP TABLE lab_tasks (id integer PRIMARY KEY, document_id integer NOT NULL REFERENCES lab_documents(id), status text NOT NULL CHECK(status IN ('pending','running','succeeded','failed')));
INSERT INTO lab_owners VALUES (1,'alice'),(2,'bob');
INSERT INTO lab_documents(id,owner_id,title,source_url,created_at) VALUES
 (1,1,'SQL关系','https://example.invalid/sql','2026-06-01T00:00:00Z'),
 (2,1,'类型边界',NULL,'2026-06-02T00:00:00Z'),
 (3,2,'bob私有资料','https://example.invalid/bob','2026-06-03T00:00:00Z'),
 (4,1,'版本竞争',NULL,'2026-06-02T00:00:00Z');
INSERT INTO lab_notes VALUES (10,1,'JOIN练习'),(11,1,'NULL练习'),(12,3,'bob私有笔记');
INSERT INTO lab_tags VALUES (1,'database'),(1,'sql'),(2,'types'),(4,'database');
INSERT INTO lab_tasks VALUES (20,1,'pending');
