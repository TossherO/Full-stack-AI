/** A bounded tool exercise. The caller supplies identity via a closed-over authorization check. */
export interface ResearchRequest {
  question: string;
  selected: string[];
  ambiguous: boolean;
}
export type Search = (question: string, ids: string[]) => Promise<{ doc: string; excerpt: string }[]>;
export async function investigate(
  input: ResearchRequest,
  allowed: (id: string) => Promise<boolean>,
  search: Search,
  decide: (excerpts: string[]) => Promise<{ enough: boolean; newQuery?: string }>,
) {
  if (input.ambiguous) return { state: 'clarify', calls: 0, evidence: [] };
  if (!input.selected.length || input.selected.length > 5) throw new Error('选择 1–5 份资料');
  const selected = [...new Set(input.selected)];
  const evidence = new Map<string, string>();
  const recheck = async () => {
    for (const id of selected) if (!(await allowed(id))) throw new Error('资料已不可用');
  };
  let query = input.question;
  for (let i = 1; i <= 2; i++) {
    // A model may suggest a shorter query, but never additional documents or a write action.
    await recheck();
    const hits = await search(query, [...selected]);
    for (const hit of hits) {
      if (!selected.includes(hit.doc) || !(await allowed(hit.doc))) throw new Error('检索范围错误');
      evidence.set(JSON.stringify([hit.doc, hit.excerpt]), hit.excerpt);
    }
    const rows = [...evidence.values()];
    await recheck();
    const verdict = await decide([...rows]);
    // An async decision may outlive the permission it started with.
    await recheck();
    if (rows.length && verdict.enough) return { state: 'ready', calls: i, evidence: rows };
    if (!verdict.newQuery?.trim() || verdict.newQuery === query || i === 2)
      return { state: 'abstain', calls: i, evidence: rows };
    query = verdict.newQuery.slice(0, 500);
  }
  throw new Error('意外状态');
}
