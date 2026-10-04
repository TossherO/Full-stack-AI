import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors.js';

const options = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
let active = 0;
export function passwordWorkInFlight(): number { return active; }
function derive(password: string, salt: Buffer): Promise<Buffer> {
  if (Buffer.byteLength(password, 'utf8') > 1024 || password.length === 0)
    return Promise.reject(new ApiError(400, 'PASSWORD_INPUT', '密码长度不符合规则'));
  if (active >= 1) return Promise.reject(new ApiError(503, 'KDF_BUSY', '密码处理繁忙，请稍后确认并重试'));
  active++;
  return new Promise((resolve, reject) => {
    try {
      scrypt(password, salt, 64, options, (error, result) => {
        active--; // HTTP 超时不能提前释放：只有实际计算完成才归还名额。
        if (error) reject(error); else resolve(result);
      });
    } catch (error) { active--; reject(error); }
  });
}
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return `scrypt$v1$131072$8$1$${salt.toString('hex')}$${hash.toString('hex')}`;
}
export async function verifyPassword(password: string, record: string): Promise<boolean> {
  const match = /^scrypt\$v1\$131072\$8\$1\$([0-9a-f]{32})\$([0-9a-f]{128})$/.exec(record);
  if (!match?.[1] || !match[2]) return false;
  const expected = Buffer.from(match[2], 'hex');
  const actual = await derive(password, Buffer.from(match[1], 'hex'));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
