"use client";

import { useEffect, useMemo, useState } from "react";

import { fetchActiveTeamsGroups } from "../lib/broadcast.api";
import { groupMessageIssue } from "../lib/composer.helpers";

/*
 * Destinatários: colaboradores ou grupos do Teams (#166). Os grupos só
 * recebem mensagens em branco, sem cadeia, sem links rastreados e sem o nome:
 * num grupo não há um destinatário único.
 */
export default function useTeamsGroupsAudience({
  orgId,
  channel,
  composeMode,
  chainMode,
  message,
  trackedLinks,
}) {
  const [audience, setAudience] = useState("users");
  const [teamsGroups, setTeamsGroups] = useState([]);
  const [selectedGroups, setSelectedGroups] = useState(new Set());
  const [groupQuery, setGroupQuery] = useState("");

  const isGroupAudience = audience === "groups";
  /* Porque é que esta mensagem não pode ir para grupos; null se pode. */
  const blockedReason =
    composeMode !== "blank" || chainMode
      ? "onlyBlank"
      : groupMessageIssue({ message, trackedLinks });
  const canUseGroups = channel === "teams" && !blockedReason;

  /* Se a mensagem deixar de servir para grupos, volta aos colaboradores. */
  useEffect(() => {
    if (audience === "groups" && !canUseGroups) setAudience("users");
  }, [audience, canUseGroups]);

  /* Só os grupos onde o bot ainda está podem receber mensagens. */
  useEffect(() => {
    if (!orgId || channel !== "teams") return;

    let alive = true;

    (async () => {
      try {
        const groups = await fetchActiveTeamsGroups(orgId);
        if (!alive) return;

        setTeamsGroups(groups);
      } catch (err) {
        console.warn("[Broadcast] Teams groups load error:", err);
        if (alive) setTeamsGroups([]);
      }
    })();

    return () => {
      alive = false;
    };
  }, [orgId, channel]);

  const filteredGroups = useMemo(() => {
    const term = groupQuery.trim().toLowerCase();
    if (!term) return teamsGroups;

    return teamsGroups.filter((group) =>
      String(group.name || "")
        .toLowerCase()
        .includes(term),
    );
  }, [teamsGroups, groupQuery]);

  const allGroupsSelected =
    filteredGroups.length > 0 &&
    filteredGroups.every((group) => selectedGroups.has(group.id));

  function toggleGroup(id) {
    setSelectedGroups((prev) => {
      const next = new Set(prev);

      if (next.has(id)) next.delete(id);
      else next.add(id);

      return next;
    });
  }

  function toggleAllGroups() {
    setSelectedGroups((prev) => {
      const next = new Set(prev);
      const ids = filteredGroups.map((group) => group.id);

      if (allGroupsSelected) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));

      return next;
    });
  }

  const chosenGroups = useMemo(
    () => teamsGroups.filter((group) => selectedGroups.has(group.id)),
    [teamsGroups, selectedGroups],
  );

  function chooseGroupAudience() {
    if (!canUseGroups) return;
    setAudience("groups");
  }

  return {
    audience,
    setAudience,
    isGroupAudience,
    canUseGroups,
    blockedReason,
    teamsGroups,
    selectedGroups,
    chosenGroups,
    groupQuery,
    setGroupQuery,
    filteredGroups,
    allGroupsSelected,
    toggleGroup,
    toggleAllGroups,
    chooseGroupAudience,
  };
}
