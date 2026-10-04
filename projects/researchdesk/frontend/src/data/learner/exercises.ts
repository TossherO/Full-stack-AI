import type { DataBusinessApi } from '../contracts';

function todo<T>(exercise: string): Promise<T> { return Promise.reject(new Error(`TODO ${exercise}：请实现学员 data 行为；禁止从 reference 导入答案。`)); }
/** 明确的作业边界；共同 auth/client 安全基础设施可以复用，但核心行为不能兜底 reference。 */
export function createLearnerDataBusiness(): DataBusinessApi {
  return {
    listDocuments: () => todo('D2 游标遍历'), getDocument: () => todo('D4 授权版本详情'),
    listNotes: () => todo('D3 笔记列表'), getNote: () => todo('D3 笔记版本读取'),
    updateDocument: () => todo('D3 资料 CAS'), updateNote: () => todo('D3 笔记 CAS'),
    importDocument: () => todo('D3 事务导入与幂等'), submitTask: () => todo('D5 版本任务'),
    getTask: () => todo('D5 任务状态'), getResult: () => todo('D5 版本结果'), retryTask: () => todo('D5 显式重跑'),
  };
}
