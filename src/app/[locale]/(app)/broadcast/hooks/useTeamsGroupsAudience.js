"use client";

import { useEffect, useMemo, useState } from "react";

import { fetchActiveTeamsGroups } from "../lib/broadcast.api";

/*
 * Destinatários: colaboradores ou grupos do Teams (#166). Os grupos só
 * recebem mensagens em branco, sem cadeia: num grupo não há um destinatário
 * único para as perguntas nem para a leitura.
 */
export default function useTeamsGroupsAudience({
  orgId,
  channel,
  composeMode,
  setComposeMode,
  chainMode,
}) {
  const [audience, setAudience] = useState("users");
  const [teamsGroups, setTeamsGroups] = useState([]);
  const [selectedGroups, setSelectedGroups] = useState(new Set());
  const [groupQuery, setGroupQuery] = useState("");

  const isGroupAudience = audience === "groups";
  const canUseGroups =
    channel === "teams" &&
    (composeMode === null || composeMode === "blank") &&
    !chainMode;

  /* Fora da mensagem em branco do Teams, volta aos colaboradores (#166). */
  useEffect(() => {
    if (
      audience === "groups" &&
      (channel !== "teams" || composeMode !== "blank" || chainMode)
    ) {
      setAudience("users");
    }
  }, [audience, channel, composeMode, chainMode]);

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

  /* Na mensagem em branco do Teams, "Grupos" escolhe logo esse tipo. */
  function chooseGroupAudience() {
    if (!canUseGroups) return;
    if (composeMode === null) setComposeMode("blank");
    setAudience("groups");
  }

  return {
    audience,
    setAudience,
    isGroupAudience,
    canUseGroups,
    teamsGroups,
    selectedGroups,
    groupQuery,
    setGroupQuery,
    filteredGroups,
    allGroupsSelected,
    toggleGroup,
    toggleAllGroups,
    chooseGroupAudience,
  };
}
