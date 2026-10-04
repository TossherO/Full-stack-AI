export function versionUpdate({ documentId, ownerId, expectedVersion, title }) {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) throw new Error('expectedVersion必须为正整数');
  return {
    sql: 'UPDATE documents SET title=$4 WHERE id=$1 AND owner_id=$2 AND version=$3 RETURNING id,version',
    values: [documentId, ownerId, expectedVersion, title],
  };
}
