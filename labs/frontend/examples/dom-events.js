import { appendLine, clearLines } from "./output.js";

export function setupDomEvents() {
  const outer = document.querySelector("#event-outer");
  const inner = document.querySelector("#event-inner");
  const stop = document.querySelector("#stop-bubbling");
  const output = document.querySelector("#events-output");

  function describe(event) {
    return `target=${event.target.tagName}，currentTarget=${event.currentTarget.tagName}，eventPhase=${event.eventPhase}`;
  }

  outer.addEventListener("click", (event) => {
    appendLine(output, `外层捕获：${describe(event)}`);
  }, { capture: true });

  inner.addEventListener("click", (event) => {
    appendLine(output, `按钮处理器：${describe(event)}`);
    if (stop.checked) {
      event.stopPropagation();
    }
  });

  outer.addEventListener("click", (event) => {
    appendLine(output, `外层冒泡：${describe(event)}`);
  });

  document.querySelector("#reset-events").addEventListener("click", () => {
    clearLines(output);
    stop.checked = false;
  });
}
