"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import {
  fetchTeamsGroupDetail,
  fetchTeamsGroupMembers,
  updateTeamsGroup,
} from "../../lib/teamsGroups.api";

/*
 * Estado do detalhe de um grupo do Teams: o grupo e a conversa, os membros
 * (pedidos depois, só se o bot ainda lá estiver) e o formulário de nome e
 * assistente.
 */
export default function useTeamsGroupDetail(groupId, orgId, orgLoading) {
  const { stopLoading } = useGlobalLoader();
  const translation = useTranslations();
  const showAlert = useAlert();

  /* Refs para os efeitos de carregamento não dependerem destas funções. */
  const showAlertRef = useRef(showAlert);
  const translationRef = useRef(translation);

  useEffect(() => {
    showAlertRef.current = showAlert;
    translationRef.current = translation;
  }, [showAlert, translation]);

  const [group, setGroup] = useState(null);
  const [messages, setMessages] = useState([]);
  const [assistants, setAssistants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [members, setMembers] = useState([]);
  const [membersState, setMembersState] = useState("loading");

  const [nameDraft, setNameDraft] = useState("");
  const [assistantDraft, setAssistantDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (orgLoading || !orgId) return;

    if (!groupId) {
      setLoading(false);
      setError(translationRef.current("TeamsGroups.alerts.loadFailed.message"));
      stopLoading();
      return;
    }

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError("");

        const data = await fetchTeamsGroupDetail(groupId, orgId);

        if (!alive) return;

        setGroup(data.group);
        setMessages(data.messages);
        setNameDraft(data.group?.name || "");
        setAssistantDraft(String(data.group?.assistantId ?? ""));
        setAssistants(data.assistants);
      } catch {
        if (!alive) return;

        const t = translationRef.current;
        setError(t("TeamsGroups.alerts.loadFailed.message"));
      } finally {
        if (!alive) return;

        setLoading(false);
        stopLoading();
      }
    })();

    return () => {
      alive = false;
    };
  }, [orgId, orgLoading, groupId, stopLoading]);

  /* Membros só depois de saber se o bot ainda está no grupo. */
  useEffect(() => {
    if (!group) return;

    if (!group.isActive) {
      setMembersState("removed");
      return;
    }

    let alive = true;

    (async () => {
      try {
        setMembersState("loading");

        const items = await fetchTeamsGroupMembers(group.id);

        if (!alive) return;

        setMembers(items);
        setMembersState("ready");
      } catch {
        if (alive) setMembersState("failed");
      }
    })();

    return () => {
      alive = false;
    };
  }, [group]);

  const nameChanged = nameDraft.trim() !== (group?.name || "");
  const assistantChanged = assistantDraft !== String(group?.assistantId ?? "");

  async function handleSave(event) {
    event.preventDefault();
    if (!group || (!nameChanged && !assistantChanged)) return;

    setSaving(true);

    try {
      await updateTeamsGroup(group.id, {
        ...(nameChanged ? { name: nameDraft.trim() } : {}),
        ...(assistantChanged ? { assistantId: Number(assistantDraft) } : {}),
      });

      const assistant = assistants.find((a) => String(a.id) === assistantDraft);

      setGroup((prev) => ({
        ...prev,
        name: nameDraft.trim() || null,
        assistantId: Number(assistantDraft),
        assistantName: assistant?.name ?? prev.assistantName,
      }));

      await showAlert({
        title: translation("TeamsGroups.detail.settings"),
        message: translation("TeamsGroups.detail.saved"),
        tone: "success",
      });
    } catch {
      await showAlert({
        title: translation("TeamsGroups.alerts.saveFailed.title"),
        message: translation("TeamsGroups.alerts.saveFailed.message"),
        tone: "danger",
      });
    } finally {
      setSaving(false);
    }
  }

  return {
    group,
    messages,
    assistants,
    loading,
    error,
    members,
    membersState,
    nameDraft,
    setNameDraft,
    assistantDraft,
    setAssistantDraft,
    saving,
    hasChanges: nameChanged || assistantChanged,
    handleSave,
  };
}
