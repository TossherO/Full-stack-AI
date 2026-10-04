import pg from 'pg';
import type { Pool, QueryResult, QueryResultRow } from 'pg';

export class DatabaseUnavailableError extends Error {
  constructor(cause: unknown) {
    super('数据库连接暂不可用。', { cause });
    this.name = 'DatabaseUnavailableError';
  }
}

function unavailable(cause: unknown): boolean {
  if (typeof cause !== 'object' || cause === null) return false;
  const error = cause as { message?: string; code?: string };
  return ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENETUNREACH', 'EHOSTUNREACH', 'ENOTFOUND', 'EPIPE', '57P01', '57P02', '57P03'].includes(error.code ?? '')
    || error.code?.startsWith('08') === true
    || /Query read timeout|timeout exceeded when trying to connect|Connection terminated|connection timeout/i.test(error.message ?? '');
}

/** 仅本地教学参数；迁移账户的 DDL 使用较长独立预算。 */
export function createPool(databaseUrl: string): Pool {
  const url = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('需要 PostgreSQL 连接地址。');
  // pg 允许 query 参数覆盖 host/user/port/timeout；本地合同不允许隐式改目标或预算。
  if (url.search || url.hash) throw new Error('本地数据库连接地址不接受查询参数或片段。');
  const migrating = decodeURIComponent(url.username).endsWith('_migrator');
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 5,
    connectionTimeoutMillis: 1000,
    idleTimeoutMillis: 5000,
    statement_timeout: migrating ? 30_000 : 1500,
    lock_timeout: migrating ? 5000 : 500,
    query_timeout: migrating ? 35_000 : 2500,
    idle_in_transaction_session_timeout: migrating ? 15_000 : 3000,
    application_name: 'fullstack-ai-researchdesk',
  });
  pool.on('error', () => {
    // 空闲连接错误不能变成未监听 EventEmitter error，也不能记录含凭据的配置。
    console.warn('数据库空闲连接发生错误；连接池将丢弃该连接。');
  });
  return pool;
}

/** 单条自动提交查询；多语句事务必须使用同一专用 client，不调用这个包装器。 */
export async function query<Row extends QueryResultRow = QueryResultRow>(
  pool: Pool, text: string, values?: unknown[],
): Promise<QueryResult<Row>> {
  const client = await pool.connect().catch((cause: unknown) => {
    if (unavailable(cause)) throw new DatabaseUnavailableError(cause);
    throw cause;
  });
  let destroy = false;
  try {
    return await client.query<Row>(text, values);
  } catch (cause) {
    const error = typeof cause === 'object' && cause !== null
      ? cause as { message?: string; code?: string; severity?: string }
      : {};
    // 客户端等待到期不证明服务器已停；协议/连接状态不确定时不归还给下一个请求。
    destroy = unavailable(cause) || error.code?.startsWith('08') === true
      || error.severity === 'FATAL' || error.severity === 'PANIC';
    if (unavailable(cause)) throw new DatabaseUnavailableError(cause);
    throw cause;
  } finally {
    client.release(destroy);
  }
}

export async function closePool(pool: Pool): Promise<void> {
  await pool.end();
}
