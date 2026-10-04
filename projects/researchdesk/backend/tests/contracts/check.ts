import SwaggerParser from '@apidevtools/swagger-parser';
import supertest from 'supertest';
import { z } from 'zod';
import { createApp } from '../../src/app.js';
import { createPool, closePool } from '../../src/infrastructure/database.js';
import { assertTestDatabase, seedDatabase } from '../../src/infrastructure/migrations.js';
import { hashPassword } from '../../src/infrastructure/password.js';
import { PgRepository } from '../../src/reference/pg-repository.js';
import { LearnerRepository } from '../../src/learner/repository.js';
import { documentDto, documentListDto, userDto } from '../../src/contracts/index.js';
import { testConfiguration } from '../helpers.js';

const implementation = process.argv[2];
if (implementation !== 'learner' && implementation !== 'reference') throw new Error('合同检查必须选择learner/reference');
await SwaggerParser.validate('openapi.json');
const config = testConfiguration();
const pool = createPool(config.databaseUrl); const migration = createPool(config.migrationUrl);
let setup: ReturnType<typeof createApp> | undefined;
try {
  await assertTestDatabase(migration); await seedDatabase(migration, config.password);
  setup = createApp({ repository: implementation === 'reference' ? new PgRepository(pool) : new LearnerRepository(pool),
    pool, stage: 'pg', implementation, sessionSecret: config.secret, appOrigin: config.origin, dummyHash: await hashPassword('dummy-account') });
  const client = supertest.agent(setup.app);
  const anonymous = await client.get('/api/auth/csrf').expect(200);
  const login = await client.post('/api/auth/login').set('Origin', config.origin).set('X-CSRF-Token', anonymous.body.csrfToken)
    .send({ username: 'alice', password: config.password }).expect(200);
  z.object({ user: userDto, csrfToken: z.string() }).strict().parse(login.body);
  const write = (method: 'post' | 'delete', path: string) => client[method](path).set('Origin', config.origin).set('X-CSRF-Token', login.body.csrfToken);
  const created = await write('post', '/api/documents').send({ title: '合同自造记录', sourceUrl: 'https://example.org', tags: [], content: '' }).expect(201);
  documentDto.parse(created.body);
  try {
    documentListDto.parse((await client.get('/api/documents').expect(200)).body);
    const bad = await write('post', '/api/documents').send({ ownerId: 'forged' }).expect(400);
    z.object({ error: z.object({ code: z.string(), message: z.string(), requestId: z.string().uuid() }).strict() }).strict().parse(bad.body);
  } finally { await write('delete', `/api/documents/${created.body.id}`).expect(204); }
  console.info(`OpenAPI 3.0.3结构与${implementation}真实HTTP代表样例合同通过（非全量规范形式证明）`);
} finally { if (setup) await setup.close(); await closePool(pool); await closePool(migration); }
