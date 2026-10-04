export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) { super(message); }
}
export function notFound(): never { throw new ApiError(404, 'NOT_FOUND', '对象不存在或无权访问'); }
export function todo(part: string): never { throw new ApiError(501, 'LEARNER_TODO', `尚未完成学员练习：${part}`); }
