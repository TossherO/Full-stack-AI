/** 只有test环境且有父进程IPC时才允许冻结，用于精确中断实验。 */
export async function checkpoint(stage: string, target: 'dev' | 'test', taskId?: string, signal?: AbortSignal) {
  if (target !== 'test' || !process.send || process.env.DATA_TEST_CHECKPOINT !== stage) return;
  process.send({ type: 'checkpoint', stage, taskId });
  signal?.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const clean = () => { process.off('message', resume); signal?.removeEventListener('abort', abort); };
    const abort = () => { clean(); reject(new Error('CHECKPOINT_CANCELLED')); };
    const resume = (message: unknown) => {
      if (typeof message === 'object' && message !== null && 'type' in message && message.type === 'resume') { clean(); resolve(); }
    };
    process.on('message', resume);
    signal?.addEventListener('abort', abort, { once: true });
  });
}
