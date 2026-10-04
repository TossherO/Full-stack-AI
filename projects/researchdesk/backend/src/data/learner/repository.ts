import type { Pool } from 'pg';
import type { DocumentInput } from '../../contracts/index.js';
import { todo } from '../../infrastructure/errors.js';
import type { DataDocumentPatch, DataNotePatch, DataRepository, DispatchClaim, SafeTaskError, TaskClaim, TextStats } from '../contracts/index.js';

/** 共同身份由 app 单独注入；SQL/事务/缓存授权/派发消费练习绝不借用参考答案。 */
export class LearnerDataRepository implements DataRepository {
  constructor(readonly pool: Pool) {}
  async listDocuments(_owner: string, _limit: number, _cursor?: string): ReturnType<DataRepository['listDocuments']> { return todo('D2 游标分页'); }
  async getDocumentHead(_owner: string, _id: string): ReturnType<DataRepository['getDocumentHead']> { return todo('D4 PG归属与版本'); }
  async getDocument(_owner: string, _id: string): ReturnType<DataRepository['getDocument']> { return todo('D1 授权详情'); }
  async listNotes(_owner: string, _document: string): ReturnType<DataRepository['listNotes']> { return todo('D1 授权JOIN'); }
  async getNote(_owner: string, _id: string): ReturnType<DataRepository['getNote']> { return todo('D1 笔记归属'); }
  async updateDocument(_owner: string, _id: string, _patch: DataDocumentPatch): ReturnType<DataRepository['updateDocument']> { return todo('D3 资料CAS'); }
  async updateNote(_owner: string, _id: string, _patch: DataNotePatch): ReturnType<DataRepository['updateNote']> { return todo('D3 笔记CAS'); }
  async importDocument(_owner: string, _input: DocumentInput, _key: string): ReturnType<DataRepository['importDocument']> { return todo('D3 原子导入与幂等'); }
  async submitTask(_owner: string, _document: string, _version: number, _key: string): ReturnType<DataRepository['submitTask']> { return todo('D3 版本快照与唯一键'); }
  async getTask(_owner: string, _id: string): ReturnType<DataRepository['getTask']> { return todo('D5 任务状态'); }
  async getResult(_owner: string, _id: string): ReturnType<DataRepository['getResult']> { return todo('D5 结果授权'); }
  async retryTask(_owner: string, _id: string, _run: number, _key: string): ReturnType<DataRepository['retryTask']> { return todo('D5 有界显式重跑'); }
  async claimDispatch(_limit?: number, _lease?: number): ReturnType<DataRepository['claimDispatch']> { return todo('D5 SKIP LOCKED领取'); }
  async markDispatched(_claim: DispatchClaim): ReturnType<DataRepository['markDispatched']> { return todo('D5 派发token确认'); }
  async failDispatch(_claim: DispatchClaim, _delay?: number): ReturnType<DataRepository['failDispatch']> { return todo('D5 入队失败保留'); }
  async claimTask(_id: string, _generation: number, _lease?: number): ReturnType<DataRepository['claimTask']> { return todo('D5 业务领取与fencing'); }
  async renewTask(_claim: TaskClaim, _lease?: number): ReturnType<DataRepository['renewTask']> { return todo('D5 租约续约'); }
  async completeTask(_claim: TaskClaim, _stats: TextStats): ReturnType<DataRepository['completeTask']> { return todo('D5 唯一结果与终态事务'); }
  async failTask(_claim: TaskClaim, _error: SafeTaskError, _delay?: number): ReturnType<DataRepository['failTask']> { return todo('D5 有限业务尝试'); }
  async recover(_timeout?: number, _limit?: number): ReturnType<DataRepository['recover']> { return todo('D5 CAS恢复扫描'); }
}
