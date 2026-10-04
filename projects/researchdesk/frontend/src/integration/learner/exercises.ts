import type { DocumentInput, DocumentPage, HttpApis, SafeUser } from '../../api/http/contracts';

/** 只声明学员合同，不能导入 reference 作为自动回退。 */
export async function loadAuthenticatedWorkspace(_api: HttpApis, _signal: AbortSignal): Promise<{ user: SafeUser; page: DocumentPage }> {
  // TODO：获取 token、读取身份与分页资料；处理 401；加入身份代次与取消边界。
  throw new Error('TODO：实现真实会话与资料加载，不调用参考答案。');
}
export async function createDocumentAndRefresh(_api: HttpApis, _input: DocumentInput, _signal: AbortSignal): Promise<DocumentPage> {
  // TODO：提交合法输入、显示确认结果，再刷新列表；不自动重放写请求。
  throw new Error('TODO：实现真实创建、错误映射与列表刷新。');
}
