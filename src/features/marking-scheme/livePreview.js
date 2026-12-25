export function revealPreviewItem(editor, id) {
  const pane = editor.closest(".msg-workspace, .msg-essay-workspace")
    ?.querySelector(".msg-live-preview");
  if (!pane || pane.scrollHeight <= pane.clientHeight) return;

  const item = pane.querySelector(`[data-preview-id="${CSS.escape(id)}"]`);
  if (!item) return;
  const bounds = pane.getBoundingClientRect();
  const target = item.getBoundingClientRect();
  if (target.top < bounds.top || target.bottom > bounds.bottom) {
    pane.scrollTop += target.top - bounds.top - 24;
  }
}
