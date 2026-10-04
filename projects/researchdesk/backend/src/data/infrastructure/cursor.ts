import { z } from 'zod';
import { idSchema } from '../../contracts/index.js';
import { ApiError } from '../../infrastructure/errors.js';
const cursorSchema = z.object({ v: z.literal(1), owner: idSchema, createdAt: z.iso.datetime(), id: idSchema }).strict();
export function encodeCursor(owner: string, createdAt: string, id: string): string {
  return Buffer.from(JSON.stringify(cursorSchema.parse({ v: 1, owner, createdAt, id }))).toString('base64url');
}
export function decodeCursor(value: string, owner: string): { createdAt: string; id: string } {
  try {
    if (value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('encoding');
    const bytes = Buffer.from(value, 'base64url');
    if (bytes.toString('base64url') !== value) throw new Error('encoding');
    const decoded = cursorSchema.parse(JSON.parse(bytes.toString('utf8')));
    if (decoded.owner !== owner) throw new Error('owner');
    return { createdAt: decoded.createdAt, id: decoded.id };
  } catch { throw new ApiError(400, 'INVALID_CURSOR', '游标无效或不属于当前用户'); }
}
