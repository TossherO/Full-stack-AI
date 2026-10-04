import type { Pool } from 'pg';
import type { Repository } from '../../contracts/index.js';
import { query } from '../../infrastructure/database.js';

/** 本章共同安全接线；不实现或代理旧 B4 learner repository。 */
export class PgIdentityReader implements Pick<Repository, 'findUser' | 'getUser'> {
  constructor(private readonly pool: Pool) {}
  async findUser(username: string) {
    const result = await query(this.pool, 'SELECT id,username,password_hash FROM public.users WHERE username=$1', [username]);
    const row = result.rows[0];
    return row ? { id: String(row.id), username: String(row.username), passwordHash: String(row.password_hash) } : null;
  }
  async getUser(id: string) {
    const result = await query(this.pool, 'SELECT id,username FROM public.users WHERE id=$1', [id]);
    const row = result.rows[0];
    return row ? { id: String(row.id), username: String(row.username) } : null;
  }
}
