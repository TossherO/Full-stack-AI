-- Only temporary fixtures in the current transaction. Compare the scan and sort nodes.
CREATE TEMP TABLE sample_notes AS
 SELECT n AS id, n % 100 AS owner_id, repeat('a',80) AS body FROM generate_series(1,50000) AS n;
ANALYZE sample_notes;
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
 SELECT id FROM sample_notes WHERE owner_id=9 AND id<45009 ORDER BY id DESC LIMIT 12;
CREATE INDEX sample_cursor ON sample_notes(owner_id,id DESC);
ANALYZE sample_notes;
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
 SELECT id FROM sample_notes WHERE owner_id=9 AND id<45009 ORDER BY id DESC LIMIT 12;
