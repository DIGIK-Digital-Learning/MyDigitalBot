"use client";

import { useState } from "react";

import { extendOrganizationPlan, setOrganizationPlanEnd } from "@/lib/admin/admin.api";

import { dayMonthYear, lisbonDate } from "../lib/platformAdmin.helpers";

/**
 * Prazo da Demo de cada organização: a data escolhida no calendário (ainda
 * por aplicar), «Aplicar», «+7 dias» e «Desfazer».
 *
 * `run(action)` liga o `busy` e mostra o erro; `afterChange(org)` avisa a
 * app se for a própria organização e volta a pedir os dados.
 */
export default function useDemoDeadlines({ translation, confirm, run, afterChange }) {
  /* A data escolhida no calendário de cada organização, ainda por aplicar. */
  const [endDrafts, setEndDrafts] = useState({});
  /*
   * Os prazos anteriores de cada organização, mudados nesta visita à página:
   * "Desfazer" volta ao último. Ao recarregar, a lista começa vazia.
   */
  const [endHistory, setEndHistory] = useState({});

  function setEndDraft(orgId, value) {
    setEndDrafts((prev) => ({ ...prev, [orgId]: value }));
  }

  /* Guarda o prazo atual antes de o mudar, para o "Desfazer". */
  function rememberEnd(org) {
    setEndHistory((prev) => ({
      ...prev,
      [org.id]: [...(prev[org.id] || []), lisbonDate(org.expiresAt)],
    }));
  }

  function clearEndDraft(orgId) {
    setEndDrafts((prev) => {
      const next = { ...prev };
      delete next[orgId];
      return next;
    });
  }

  /*
   * "Aplicar": a Demo passa a terminar no dia escolhido no calendário (até às
   * 23:59). Corrige um "+7 dias" a mais ou dá um prazo à medida.
   */
  async function applyPlanEnd(org) {
    const endsOn = endDrafts[org.id];
    if (!endsOn || endsOn === lisbonDate(org.expiresAt)) return;

    const confirmed = await confirm({
      title: translation("Admin.organizations.endTitle"),
      message: translation("Admin.organizations.endMessage", {
        org: org.name,
        plan: org.plan?.name ?? "",
        date: dayMonthYear(endsOn),
      }),
      confirmText: translation("Admin.organizations.endConfirm"),
      cancelText: translation("Admin.cancel"),
    });
    if (!confirmed) return;

    await run(async () => {
      await setOrganizationPlanEnd(org.id, endsOn);
      rememberEnd(org);
      clearEndDraft(org.id);
      await afterChange(org);
    });
  }

  /*
   * "Desfazer": volta ao prazo de antes da última mudança feita nesta visita.
   * Um prazo que já tinha passado volta a hoje (o fim não pode ser no
   * passado). Fica no histórico do cliente, como as outras mudanças.
   */
  async function undoPlanEnd(org) {
    const history = endHistory[org.id] || [];
    const previous = history[history.length - 1];
    if (!previous) return;

    const today = lisbonDate(Date.now());
    const endsOn = previous < today ? today : previous;

    await run(async () => {
      await setOrganizationPlanEnd(org.id, endsOn);
      setEndHistory((prev) => ({ ...prev, [org.id]: history.slice(0, -1) }));
      clearEndDraft(org.id);
      await afterChange(org);
    });
  }

  /* Mais 7 dias de Demo, sem mudar de plano (#208). */
  async function extendPlan(org) {
    const confirmed = await confirm({
      title: translation("Admin.organizations.extendTitle"),
      message: translation("Admin.organizations.extendMessage", {
        org: org.name,
        plan: org.plan?.name ?? "",
      }),
      confirmText: translation("Admin.organizations.extend"),
      cancelText: translation("Admin.cancel"),
    });
    if (!confirmed) return;

    await run(async () => {
      await extendOrganizationPlan(org.id, 7);
      rememberEnd(org);
      clearEndDraft(org.id);
      await afterChange(org);
    });
  }

  return {
    endDrafts,
    endHistory,
    setEndDraft,
    applyPlanEnd,
    undoPlanEnd,
    extendPlan,
  };
}
