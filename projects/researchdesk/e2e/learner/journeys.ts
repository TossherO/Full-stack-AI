import type { Journey } from '../fixtures/browser.js';
const todo = (name: string): never => { throw new Error(`TODO O1 ${name}: implement actual user-visible actions, bounded waiting and assertions; no reference fallback.`); };
export async function session(_journey: Journey) { todo('session'); }
export async function documentsAndNotes(_journey: Journey) { todo('documents-and-notes'); }
export async function isolation(_journey: Journey) { todo('two-user-isolation'); }
export async function tasksAndCitations(_journey: Journey) { todo('tasks-and-citations'); }
export async function cancellation(_journey: Journey) { todo('cancel-and-late-results'); }
export async function approval(_journey: Journey) { todo('approval'); }
