-- 原创50000条合成TEMP记录；本连接关闭即移除，无dev reset。
CREATE TEMP TABLE lab_index_documents(id integer PRIMARY KEY,owner_id integer NOT NULL,created_at timestamptz NOT NULL,title text NOT NULL);
CREATE TEMP TABLE lab_index_tasks(id integer PRIMARY KEY,state text NOT NULL,next_dispatch_at timestamptz NOT NULL);
INSERT INTO lab_index_documents
SELECT g,1+(g%100),timestamptz '2026-06-01T00:00:00Z'+((g/10)::integer*interval '1 second'),'synthetic-'||g FROM generate_series(1,50000) g;
INSERT INTO lab_index_tasks
SELECT g,CASE WHEN g%101=0 THEN 'pending' ELSE 'succeeded' END,
timestamptz '2026-06-01T00:00:00Z'+((g%1000)*interval '1 second') FROM generate_series(1,50000) g;
ANALYZE lab_index_documents;
ANALYZE lab_index_tasks;
