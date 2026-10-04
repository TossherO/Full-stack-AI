export const queries = [
  { id: 'recent-documents', sql: 'SELECT id,title FROM lab_index_documents WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 20', values: [8] },
  { id: 'due-dispatch', sql: "SELECT id FROM lab_index_tasks WHERE state='pending' AND next_dispatch_at<=$1 ORDER BY next_dispatch_at,id LIMIT 20", values: ['2026-06-01T00:05:00Z'] },
];
