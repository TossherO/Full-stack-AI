export const queries = ['E7', 'E8', 'E9', 'E10'].map(id => ({ id, values: [], sql() { throw new Error(`TODO ${id}：按task.md实现有界SELECT/WITH`); } }));
