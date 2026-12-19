export function editDraft(
  before: Record<string, string>,
  id: string,
  text: string,
): Record<string, string> {
  return { ...before, [id]: text };
}
