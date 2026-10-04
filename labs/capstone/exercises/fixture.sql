-- 合成教学数据，TEMP关系只在本连接存在，不读取/改动业务表。
CREATE TEMP TABLE lab_documents(id integer PRIMARY KEY, owner_id text NOT NULL);
CREATE TEMP TABLE lab_tasks(id integer PRIMARY KEY, owner_id text NOT NULL, document_id integer REFERENCES lab_documents(id), status text CHECK(status IN ('succeeded','failed','cancelled','queued')), created_at timestamptz NOT NULL);
CREATE TEMP TABLE lab_edges(source text NOT NULL,destination text NOT NULL,PRIMARY KEY(source,destination));
INSERT INTO lab_documents VALUES(1,'alice'),(2,'alice'),(3,'alice'),(4,'bob'),(5,'empty');
INSERT INTO lab_tasks VALUES
 (10,'alice',1,'succeeded','2026-01-01T00:00:00Z'),
 (11,'alice',1,'failed','2026-01-02T00:00:00Z'),
 (12,'alice',2,'cancelled','2026-01-03T00:00:00Z'),
 (13,'alice',2,'queued','2026-01-03T00:00:00Z'),
 (20,'bob',4,'succeeded','2026-01-01T00:00:00Z'),
 (21,'bob',4,'succeeded','2026-01-01T00:00:00Z');
INSERT INTO lab_edges VALUES('a','b'),('a','c'),('b','d'),('c','d'),('d','a'),('x','y'),('self','self');
