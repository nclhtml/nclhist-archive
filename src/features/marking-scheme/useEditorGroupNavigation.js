import { useState } from "react";
import { editorGroupIndex } from "./editorGroups.js";

export function useEditorGroupNavigation(groups, onSelect) {
  const [single, setSingle] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const index = editorGroupIndex(groups, selectedId);
  const ids = groups[index] ?? [];

  function select(id) {
    setSelectedId(id);
    if (single) onSelect?.(id);
  }

  function changeView(nextSingle) {
    setSingle(nextSingle);
    if (nextSingle && ids.length) onSelect?.(ids[0]);
  }

  return { single, index, ids, select, changeView, groups };
}
