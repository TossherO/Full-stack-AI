export function canPublishResult(task, result) {
  return !!task && !!result && task.status === 'succeeded' && typeof task.id === 'string' && task.id === result.taskId && Number.isSafeInteger(task.revision) && task.revision > 0 && task.revision === result.revision && Number.isSafeInteger(task.generation) && task.generation > 0 && task.generation === result.generation;
}
