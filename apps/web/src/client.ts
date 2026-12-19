export async function request<T>(path: string, csrf?: string, body?: unknown, key?: string): Promise<T> {
  const res = await fetch('/api/' + path, {
    signal: AbortSignal.timeout(12000),
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('服务未返回 JSON');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}
