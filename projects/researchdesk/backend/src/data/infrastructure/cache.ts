import { Redis } from 'ioredis';
import { dataDocumentDto } from '../contracts/index.js';
import type { DataDocument, DataRepository } from '../contracts/index.js';
import type { DataMode, DataTarget } from './runtime.js';
import { DATA_PROJECT } from './runtime.js';

export class VersionedDocumentCache {
  private readonly redis: Redis;
  private readonly prefix: string;
  readonly metrics = { hits: 0, misses: 0, fallbacks: 0 };
  constructor(private readonly repository: DataRepository, url: string, private readonly target: DataTarget,
    mode: DataMode, private readonly ttlSeconds = 30, private readonly beforeFill?: (document: DataDocument) => Promise<void>) {
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 300) throw new Error('缓存TTL必须有界');
    this.prefix = `rd:${target}:cache:${mode}:metadata:v1:`;
    this.redis = new Redis(url, { lazyConnect: true, enableReadyCheck: false, disableClientInfo: true,
      enableOfflineQueue: false, maxRetriesPerRequest: 1, retryStrategy: () => null, connectTimeout: 400, commandTimeout: 500 });
    this.redis.on('error', () => { /* 可重建缓存不打印原始异常/配置。 */ });
  }
  key(owner: string, id: string, version: number) { return `${this.prefix}${owner}:${id}:${version}`; }
  async get(owner: string, id: string): Promise<DataDocument | null> {
    // 每次先PG授权及版本；PG故障绝不回退缓存，cache中存在不授予权限。
    const head = await this.repository.getDocumentHead(owner, id);
    if (!head) return null;
    const key = this.key(owner, id, head.version);
    let ready = false;
    try {
      if (this.redis.status === 'wait' || this.redis.status === 'end') await this.redis.connect();
      if (await this.redis.get(`rd:${this.target}:cache:environment`) !== `${DATA_PROJECT}/${this.target}/cache`) throw new Error('缓存实例标记不符');
      ready = true;
      const value = await this.redis.get(key);
      if (value) {
        const document = dataDocumentDto.parse(JSON.parse(value));
        if (document.id !== id || document.ownerId !== owner || document.version !== head.version) throw new Error('缓存DTO身份不符');
        this.metrics.hits++; return document;
      }
      this.metrics.misses++;
    } catch { this.metrics.fallbacks++; }
    const document = await this.repository.getDocument(owner, id);
    if (document && ready) {
      try {
        await this.beforeFill?.(document);
        // 迟到的v1只填v1 key；下一请求PG读到v2后不会使用它。
        await this.redis.set(this.key(owner, id, document.version), JSON.stringify(dataDocumentDto.parse(document)), 'EX', this.ttlSeconds);
      } catch { this.metrics.fallbacks++; }
    }
    return document;
  }
  close() { this.redis.disconnect(); }
}
