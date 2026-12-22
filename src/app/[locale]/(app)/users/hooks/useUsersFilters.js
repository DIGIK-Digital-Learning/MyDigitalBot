"use client";

import { useMemo, useState } from "react";

import { filterUsers } from "../lib/users.helpers";

/** Pesquisa e filtros por tags e assistentes, e a lista que fica visível. */
export default function useUsersFilters(users) {
  const [query, setQuery] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState([]);
  const [selectedAssistantIds, setSelectedAssistantIds] = useState([]);

  const visible = useMemo(
    () =>
      filterUsers(users, {
        query,
        tagIds: selectedTagIds,
        assistantIds: selectedAssistantIds,
      }),
    [users, query, selectedTagIds, selectedAssistantIds],
  );

  function removeTag(id) {
    setSelectedTagIds((prev) => prev.filter((x) => x !== id));
  }

  function removeAssistant(id) {
    setSelectedAssistantIds((prev) => prev.filter((x) => x !== id));
  }

  function clearFilters() {
    setSelectedTagIds([]);
    setSelectedAssistantIds([]);
  }

  return {
    query,
    setQuery,
    selectedTagIds,
    setSelectedTagIds,
    selectedAssistantIds,
    setSelectedAssistantIds,
    activeFilterCount: selectedTagIds.length + selectedAssistantIds.length,
    visible,
    removeTag,
    removeAssistant,
    clearFilters,
  };
}
