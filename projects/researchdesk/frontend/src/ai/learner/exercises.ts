import type { AiBusinessApi, AiCitation, AiSource, AiTask } from '../contracts';
function todo<T>(name: string): T { throw new Error(`TODO ${name}：实现学员 AI 核心，不从 reference 导入答案。`); }
export function readCitation(_source: AiSource, _citation: AiCitation): string { return todo('A2 code point 引用校验'); }
export function acceptRevision(_current: AiTask | null, _incoming: AiTask): boolean { return todo('A3 任务/revision 去重'); }
export function createLearnerAiBusiness(): AiBusinessApi {
  const asyncTodo = <T>(name: string) => Promise.reject<T>(new Error(`TODO ${name}：学员实现尚未完成。`));
  return {
    listDocuments: () => asyncTodo('A1 授权资料版本'), createDocument: () => asyncTodo('A1 创建人工资料'),
    createTask: () => asyncTodo('A1 请求契约'), getTask: () => asyncTodo('A3 持久状态'), getResult: () => asyncTodo('A2 严格输出'),
    getSource: () => asyncTodo('A2 引用快照'), getApproval: () => asyncTodo('A4 固定动作预览'), decideApproval: () => asyncTodo('A4 显式审批'),
    cancelTask: () => asyncTodo('A3 取消确认'), subscribe: () => todo('A3 SSE 退订与隔离'),
  };
}
