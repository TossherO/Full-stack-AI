function todo(name) { throw new Error(`学员 TODO：请在 starter/js/data.mjs 实现 ${name}，不要导入 solution。`); }

/** 校验数组、字段与唯一 id，返回新对象；参见 task.md。 */
export function validateEntries(value) { return todo('validateEntries(value)'); }

/** message 子串查询 AND level 匹配；不修改输入。 */
export function filterEntries(entries, { query = '', level = 'all' } = {}) { return todo('filterEntries(entries, options)'); }

/** 返回 {load,cancel}；用 AbortController + 请求序号屏蔽旧结果。 */
export function createLatestLoader({ fetchImpl = globalThis.fetch, onState }) { return todo('createLatestLoader(options)'); }
