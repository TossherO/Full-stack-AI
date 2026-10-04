import { appendLine, clearLines } from "./output.js";

export function setupEventLoop() {
  const output = document.querySelector("#loop-output");
  let pendingTimer = null;
  let generation = 0;

  function reset() {
    generation += 1;
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    clearLines(output);
  }

  document.querySelector("#run-loop").addEventListener("click", () => {
    reset();
    const currentGeneration = generation;
    appendLine(output, "A · 同步开始");

    // 先安排定时器不意味着它先于微任务执行。
    pendingTimer = setTimeout(() => {
      if (currentGeneration !== generation) return;
      pendingTimer = null;
      appendLine(output, "D · 零延迟定时器回调");
    }, 0);

    Promise.resolve().then(() => {
      // 已排队的 Promise 回调不能用 clearTimeout 清除；重置后忽略旧轮次。
      if (currentGeneration !== generation) return;
      appendLine(output, "C · Promise 微任务回调");
    });

    appendLine(output, "B · 同步结束");
  });

  document.querySelector("#reset-loop").addEventListener("click", reset);
  window.addEventListener("pagehide", reset);
}
