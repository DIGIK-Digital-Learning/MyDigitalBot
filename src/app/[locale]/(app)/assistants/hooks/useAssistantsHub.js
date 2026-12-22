"use client";

import { useState } from "react";

import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import usePlanLimits from "@/app/hooks/usePlanLimits";

import { isAssistantsFull } from "../lib/assistants.helpers";
import useAssistantAlerts from "./useAssistantAlerts";
import useAssistantEditor from "./useAssistantEditor";
import useAssistantSelection from "./useAssistantSelection";
import { useVectorStoreActions, useVectorStoreDraft } from "./useVectorStore";

/* Junta o estado do ecrã dos assistentes: lista, edição, coleção e criar. */
export default function useAssistantsHub() {
  const { user, loading: authLoading, supabase } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const orgId = org?.id || null;
  const { plan, limits, usage, reload: reloadPlanUsage } = usePlanLimits(orgId);

  const alerts = useAssistantAlerts(limits);
  const storeDraft = useVectorStoreDraft();
  const selection = useAssistantSelection({
    orgId,
    ready: !authLoading && !orgLoading,
    onDetailReset: storeDraft.resetEdit,
  });
  const editor = useAssistantEditor({ selection, alerts, reloadPlanUsage });
  const storeActions = useVectorStoreActions({
    draft: storeDraft,
    selection,
    orgId,
    supabase,
    alerts,
  });

  const [isModalOpen, setIsModalOpen] = useState(false);

  function openCreate() {
    if (!orgId) return;
    setIsModalOpen(true);
  }

  async function handleAssistantCreated() {
    if (!orgId) {
      setIsModalOpen(false);
      return;
    }
    await selection.reloadAndSelectNewest();
    setIsModalOpen(false);
    reloadPlanUsage();
  }

  /* Trocar de assistente sai da edição sem guardar. */
  function selectAssistant(id) {
    editor.cancelEdit();
    selection.setSelectedId(id);
  }

  return {
    orgId,
    plan,
    limits,
    usage,
    authLoading,
    orgLoading,
    /*
     * Limite de assistentes do plano: contador "1 / 20" no cabeçalho da lista
     * e o botão de criar desativado quando a conta está cheia.
     */
    assistantsFull: isAssistantsFull(limits, usage),
    isListLoading:
      authLoading || orgLoading || (orgId && !selection.listLoaded),
    selection,
    selectAssistant,
    editor,
    storeDraft,
    storeActions,
    alerts,
    createModal: {
      open: isModalOpen,
      openCreate,
      close: () => setIsModalOpen(false),
      onCreated: handleAssistantCreated,
    },
  };
}
