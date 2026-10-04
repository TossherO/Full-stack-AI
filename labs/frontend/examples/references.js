import { appendLine, clearLines } from "./output.js";

export function setupReferences() {
  const output = document.querySelector("#references-output");

  document.querySelector("#run-references").addEventListener("click", () => {
    clearLines(output);
    const original = { title: "初始标题", meta: { score: 1 } };
    const alias = original;
    const shallow = { ...original };
    // 这里只独立复制已知的一层 meta，不声称可以复制任意深度的数据。
    const copiedMeta = { ...original, meta: { ...original.meta } };

    appendLine(output, `alias === original → ${alias === original}`);
    appendLine(output, `shallow === original → ${shallow === original}`);
    appendLine(output, `shallow.meta === original.meta → ${shallow.meta === original.meta}`);
    appendLine(output, `copiedMeta.meta === original.meta → ${copiedMeta.meta === original.meta}`);

    alias.title = "经别名修改";
    appendLine(output, `别名修改 title：original=${original.title}，shallow=${shallow.title}`);

    shallow.title = "浅拷贝独立的顶层修改";
    appendLine(output, `浅拷贝修改 title：original=${original.title}，shallow=${shallow.title}`);

    shallow.meta.score += 1;
    appendLine(output, `浅拷贝修改 meta.score：original=${original.meta.score}，shallow=${shallow.meta.score}，copiedMeta=${copiedMeta.meta.score}`);
  });

  document.querySelector("#reset-references").addEventListener("click", () => {
    clearLines(output);
  });
}
