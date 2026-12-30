"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { asList } from "../lib/helpers";
import {
  fetchBroadcastUsers,
  fetchRecipientFilters,
} from "../lib/broadcast.api";
import {
  canReceiveOn,
  filterBroadcastUsers,
  normalizeBroadcastUsers,
} from "../lib/broadcastPayloads.helpers";

/*
 * Colaboradores que podem receber a mensagem: a lista, a pesquisa, os
 * filtros por grupo e assistente, e quem está escolhido.
 */
export default function useBroadcastRecipients({
  orgId,
  channel,
  translation,
  showAlert,
  stopLoading,
}) {
  const showAlertRef = useRef(showAlert);

  useEffect(() => {
    showAlertRef.current = showAlert;
  }, [showAlert]);

  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState(new Set());

  const [allTags, setAllTags] = useState([]);
  const [assistantsList, setAssistantsList] = useState([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterBtnRef = useRef(null);
  const [selectedTagIds, setSelectedTagIds] = useState([]);
  const [selectedAssistantIds, setSelectedAssistantIds] = useState([]);
  const activeFilterCount = selectedTagIds.length + selectedAssistantIds.length;

  const getUsers = useCallback(async () => {
    if (!orgId) return;

    try {
      const data = await fetchBroadcastUsers(orgId);

      setUsers(asList(data, "items"));
    } catch (err) {
      console.warn("[Broadcast] users load error:", err);

      setUsers([]);

      await showAlertRef.current({
        title: translation("Broadcast.alerts.usersLoadFailed.title"),
        message: translation("Broadcast.alerts.usersLoadFailed.message"),
        tone: "danger",
      });
    }
  }, [orgId, translation]);

  useEffect(() => {
    if (!orgId) return;

    let alive = true;

    (async () => {
      try {
        const { assistantsData, tagsData } = await fetchRecipientFilters(orgId);

        if (!alive) return;

        setAssistantsList(asList(assistantsData, "items"));
        setAllTags(asList(tagsData, "items"));
      } catch (err) {
        console.warn("[Broadcast] filters load error:", err);

        if (!alive) return;

        setAssistantsList([]);
        setAllTags([]);

        await showAlertRef.current({
          title: translation("Broadcast.alerts.filtersLoadFailed.title"),
          message: translation("Broadcast.alerts.filtersLoadFailed.message"),
          tone: "danger",
        });
      }
    })();

    return () => {
      alive = false;
    };
  }, [orgId, translation]);

  useEffect(() => {
    if (!orgId) return;

    let alive = true;

    (async () => {
      await getUsers();

      if (alive) {
        setUsersLoading(false);
        stopLoading();
      }
    })();

    return () => {
      alive = false;
    };
  }, [orgId, getUsers, stopLoading]);

  const normalizedUsers = useMemo(() => normalizeBroadcastUsers(users), [users]);

  /* Quem vai mesmo receber: no WhatsApp, sem quem não tem telefone. */
  const selectedUsers = useMemo(
    () =>
      normalizedUsers.filter(
        (u) => selected.has(u.id) && canReceiveOn(u, channel),
      ),
    [normalizedUsers, selected, channel],
  );

  const filtered = useMemo(
    () =>
      filterBroadcastUsers(normalizedUsers, {
        q,
        selectedTagIds,
        selectedAssistantIds,
        channel,
      }),
    [normalizedUsers, q, selectedTagIds, selectedAssistantIds, channel],
  );

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);

      if (next.has(id)) next.delete(id);
      else next.add(id);

      return next;
    });
  }

  function toggleAllCurrent() {
    setSelected((prev) => {
      const next = new Set(prev);
      const ids = filtered.map((u) => u.id);
      const allSel = ids.length > 0 && ids.every((id) => next.has(id));

      if (allSel) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }

      return next;
    });
  }

  const allOnPageSelected =
    filtered.length > 0 && filtered.every((u) => selected.has(u.id));

  return {
    usersLoading,
    q,
    setQ,
    selected,
    selectedUsers,
    filtered,
    toggleOne,
    toggleAllCurrent,
    allOnPageSelected,
    allTags,
    assistantsList,
    filterOpen,
    setFilterOpen,
    filterBtnRef,
    selectedTagIds,
    setSelectedTagIds,
    selectedAssistantIds,
    setSelectedAssistantIds,
    activeFilterCount,
  };
}
