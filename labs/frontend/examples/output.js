/** 只做安全文本输出；不是日志回放器的 UI 层。 */
export function appendLine(list, text) {
  const item = document.createElement("li");
  item.textContent = text;
  list.append(item);
}

export function clearLines(list) {
  list.textContent = "";
}
