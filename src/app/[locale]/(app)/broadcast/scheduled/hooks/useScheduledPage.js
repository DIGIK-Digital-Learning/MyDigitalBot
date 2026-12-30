"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import usePlanLimits from "@/app/hooks/usePlanLimits";
import useSeenSince from "@/app/hooks/useSeenSince";
import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";

import { ACTIVE_FILTER } from "../lib/scheduled.helpers";

import useClosedChains from "./useClosedChains";
import useScheduledItems from "./useScheduledItems";
import useScheduledFilters from "./useScheduledFilters";
import useScheduledModals from "./useScheduledModals";
import useScheduledActions from "./useScheduledActions";

/* Página «Mensagens agendadas»: junta os hooks de cada assunto. */
export default function useScheduledPage() {
  const t = useTranslations("BroadcastScheduled");
  const usageTranslation = useTranslations("Plans.usage");
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  /* Etiqueta "Novo" nas agendadas criadas desde a última visita. */
  const isNewScheduled = useSeenSince("seen.scheduled", org?.id);

  /* Limite de agendadas do plano (#186): contador "2 / 100" no cabeçalho. */
  const {
    limits: planLimits,
    usage: planUsage,
    reload: reloadPlanUsage,
  } = usePlanLimits(org?.id);
  const confirm = useConfirm();
  const showAlert = useAlert();

  const list = useScheduledItems({
    orgId: org?.id,
    orgLoading,
    translation: t,
    showAlert,
    reloadPlanUsage,
  });
  const [statusFilter, setStatusFilter] = useState(ACTIVE_FILTER);
  /* As sequências que já acabaram só se pedem quando o filtro as mostra. */
  const closedChains = useClosedChains({
    orgId: org?.id,
    filter: statusFilter,
    version: list.version,
  });
  const filters = useScheduledFilters({
    items: list.items,
    closedChains: closedChains.items,
    closed: list.closed,
    statusFilter,
    setStatusFilter,
    translation: t,
  });
  const modals = useScheduledModals();
  const actions = useScheduledActions({
    orgId: org?.id,
    translation: t,
    showAlert,
    confirm,
    list,
    modals,
    reloadPlanUsage,
  });

  /* Correntes: as que estão abertas na tabela. */
  const [expandedChains, setExpandedChains] = useState(() => new Set());

  function toggleChain(id) {
    setExpandedChains((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /*
   * ?view=<id> abre logo essa mensagem (vem da página de multimédia). Espera
   * que ela apareça na lista, porque a organização e a lista chegam depois do
   * primeiro render. O parâmetro sai do URL para não reabrir ao atualizar.
   */
  const viewParam = searchParams.get("view");
  const viewHandledRef = useRef(false);
  const { openViewModal } = modals;

  useEffect(() => {
    if (!viewParam || viewHandledRef.current) return;

    const item = list.items.find((x) => String(x.id) === viewParam);
    if (!item) return;

    viewHandledRef.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    openViewModal(item);
    // openViewModal muda a cada render; o efeito só depende do parâmetro e da lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewParam, list.items]);

  return {
    t,
    usageTranslation,
    planLimits,
    planUsage,
    isNewScheduled,
    list,
    closedChains,
    filters,
    modals,
    actions,
    expandedChains,
    toggleChain,
  };
}
