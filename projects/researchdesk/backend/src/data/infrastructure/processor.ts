import { createHash } from 'node:crypto';
import { textStats } from '../contracts/index.js';
import type { TextStats } from '../contracts/index.js';

/** 确定性本地fake，不发网络请求；统计口径固定，未来替换AI处理器。 */
export function processText(input: string): TextStats {
  if (typeof input !== 'string' || input.length > 8000) throw new Error('处理输入超出边界');
  return textStats.parse({ characterCount: Array.from(input).length, wordCount: input.trim() ? input.trim().split(/\s+/u).length : 0,
    lineCount: input ? input.split(/\r\n|\n|\r/u).length : 0, paragraphCount: input.trim() ? input.trim().split(/(?:\r?\n\s*){2,}/u).filter(Boolean).length : 0,
    inputSha256: createHash('sha256').update(input).digest('hex') });
}
