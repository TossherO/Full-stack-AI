/** 原创参考SQL；不由默认学员命令导入。sql是函数，与starter合同一致。 */
export const queries = [
  { id: 'Q1', sql: () => 'SELECT id,title FROM lab_documents WHERE owner_id=$1 ORDER BY id', values: [1] },
  { id: 'Q2', sql: () => 'SELECT o.username,count(d.id)::int AS document_count FROM lab_owners o LEFT JOIN lab_documents d ON d.owner_id=o.id GROUP BY o.id,o.username ORDER BY o.username', values: [] },
  { id: 'Q3', sql: () => 'SELECT d.id,count(n.id)::int AS note_count FROM lab_documents d LEFT JOIN lab_notes n ON n.document_id=d.id WHERE d.owner_id=$1 GROUP BY d.id ORDER BY d.id', values: [1] },
  { id: 'Q4', sql: () => 'SELECT DISTINCT t.tag FROM lab_tags t JOIN lab_documents d ON d.id=t.document_id WHERE d.owner_id=$1 ORDER BY t.tag', values: [1] },
  { id: 'Q5', sql: () => 'SELECT id FROM lab_documents WHERE owner_id=$1 AND source_url IS NULL ORDER BY id', values: [1] },
  { id: 'Q6', sql: () => 'SELECT n.id,n.document_id FROM lab_notes n JOIN lab_documents d ON d.id=n.document_id WHERE d.owner_id=$1 ORDER BY n.id', values: [1] },
  { id: 'Q7', sql: () => 'SELECT id,title FROM lab_documents WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 2', values: [1] },
  { id: 'Q8', sql: () => 'SELECT d.id,count(n.id)::int AS note_count FROM lab_documents d LEFT JOIN lab_notes n ON n.document_id=d.id WHERE d.owner_id=$1 GROUP BY d.id HAVING count(n.id)>0 ORDER BY d.id', values: [1] },
];
