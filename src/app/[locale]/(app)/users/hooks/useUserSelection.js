"use client";

import { useMemo, useState } from "react";

/** Utilizadores marcados na lista; «todos» refere-se aos visíveis. */
export default function useUserSelection(visible) {
  const [selected, setSelected] = useState(new Set());

  const allVisibleIds = visible.map((u) => u.id);
  const allChecked =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => selected.has(id));

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allChecked) allVisibleIds.forEach((id) => next.delete(id));
      else allVisibleIds.forEach((id) => next.add(id));
      return next;
    });
  }

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelected(new Set());
  }

  const selectedIds = useMemo(() => Array.from(selected), [selected]);

  return {
    isSelected: (id) => selected.has(id),
    selectedIds,
    selectedCount: selected.size,
    allChecked,
    toggleAll,
    toggleOne,
    clearSelection,
  };
}
