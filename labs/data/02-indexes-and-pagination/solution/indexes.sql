-- 原创索引参考，对应两个查询；不是所有业务都需建立这些索引。
CREATE INDEX lab_recent_documents ON lab_index_documents(owner_id,created_at DESC,id DESC);
CREATE INDEX lab_due_dispatch ON lab_index_tasks(next_dispatch_at,id) WHERE state='pending';
ANALYZE lab_index_documents;
ANALYZE lab_index_tasks;
