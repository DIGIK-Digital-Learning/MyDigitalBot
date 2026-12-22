"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import usePlanLimitPrompt from "@/app/hooks/usePlanLimitPrompt";
import useRefreshOnReturn from "@/app/hooks/useRefreshOnReturn";
import { TRIGGER_NOT_AVAILABLE } from "@/lib/automations/triggers";
import { TEAMS_NOT_CONNECTED, WHATSAPP_NOT_CONNECTED } from "@/lib/whatsapp/channel";

import {
  deleteAutomationRule,
  fetchAutomationsOverview,
  runAutomationJob,
  saveAutomationRule,
  setAutomationRuleActive,
  setReadChainsEnabled as saveReadChainsEnabled,
} from "../lib/automations.api";

/*
 * Estado e ações do ecrã das automações: as listas, o formulário de uma
 * regra, ativar, apagar, as correntes de leitura e correr os trabalhos à mão.
 * `ready` diz se a sessão e a organização já carregaram.
 */
export default function useAutomations({ orgId, ready, reloadPlanUsage }) {
  const confirm = useConfirm();
  const showAlert = useAlert();
  const promptPlanLimit = usePlanLimitPrompt();

  const translation = useTranslations("Automations");
  const planTranslation = useTranslations("Plans.limits");
  const channelTranslation = useTranslations("ChannelPending");

  const showAlertRef = useRef(showAlert);

  useEffect(() => {
    showAlertRef.current = showAlert;
  }, [showAlert]);

  const [rules, setRules] = useState([]);
  const [runs, setRuns] = useState([]);
  const [assistants, setAssistants] = useState([]);
  const [materialized, setMaterialized] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [saving, setSaving] = useState(false);

  const [readChainsEnabled, setReadChainsEnabled] = useState(false);
  const [readChainsSaving, setReadChainsSaving] = useState(false);

  const assistantsById = useMemo(() => {
    const map = new Map();

    assistants.forEach((a) => map.set(Number(a.id), a));

    return map;
  }, [assistants]);

  const ruleMap = useMemo(() => {
    const map = new Map();

    rules.forEach((r) => map.set(r.id, r));

    return map;
  }, [rules]);

  /*
   * `silent`: ao voltar à página (#236) as listas trocam sem o ecrã de
   * carregamento e sem aviso se falhar (fica o que já estava).
   */
  const refreshAll = useCallback(
    async ({ silent = false } = {}) => {
      /* O contador acompanha cada criação, alteração e remoção. */
      reloadPlanUsage();

      if (!orgId) return;

      if (!silent) setLoading(true);

      try {
        const overview = await fetchAutomationsOverview(orgId);

        setRules(overview.rules);
        setRuns(overview.runs);
        setMaterialized(overview.materialized);
        setAssistants(overview.assistants);
        setReadChainsEnabled(overview.readChainsEnabled);
      } catch (err) {
        console.warn("[Automations] refresh error:", err);

        if (!silent && typeof showAlertRef.current === "function") {
          await showAlertRef.current({
            title: translation("alerts.loadFailed.title"),
            message: translation("alerts.loadFailed.message"),
            tone: "danger",
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orgId, translation, reloadPlanUsage],
  );

  useEffect(() => {
    if (!ready || !orgId) return;
    refreshAll();
  }, [ready, orgId, refreshAll]);

  useRefreshOnReturn(
    useCallback(() => refreshAll({ silent: true }), [refreshAll]),
  );

  function openNewRule() {
    setEditingRule(null);
    setModalOpen(true);
  }

  function openEditRule(rule) {
    setEditingRule(rule);
    setModalOpen(true);
  }

  function closeRuleModal() {
    setModalOpen(false);
    setEditingRule(null);
  }

  async function handleSaveRule(ruleInput) {
    if (!orgId) {
      await showAlert({
        title: translation("alerts.noOrg.title"),
        message: translation("alerts.noOrg.message"),
        tone: "warning",
      });

      return;
    }

    const isEdit = Boolean(ruleInput.id);

    setSaving(true);

    try {
      const { ok, data } = await saveAutomationRule(orgId, ruleInput);

      /*
       * Limite de automações do plano (#186): aviso simples, só com OK. O
       * formulário fica aberto, com os dados, para apagar outra automação
       * e voltar a tentar.
       */
      /* A Demo terminou (#209): aviso com "Ativar plano". */
      if (await promptPlanLimit(data)) return;

      /* Canal ainda por ligar (#301): a automação não pode ficar ativa. */
      if (
        data?.code === WHATSAPP_NOT_CONNECTED ||
        data?.code === TEAMS_NOT_CONNECTED
      ) {
        const which = data.code === TEAMS_NOT_CONNECTED ? "Teams" : "Whatsapp";
        await showAlert({
          title: channelTranslation(`errorTitle${which}`),
          message: channelTranslation(`errorMessage${which}`),
          tone: "warning",
        });
        return;
      }

      if (data?.code === "AUTOMATION_LIMIT_REACHED") {
        await showAlert({
          title: planTranslation("automationsTitle"),
          message: planTranslation("automations", { limit: data.limit }),
          tone: "warning",
        });
        return;
      }

      if (!ok) {
        throw new Error(data?.error || "Failed to save automation rule");
      }

      closeRuleModal();

      await refreshAll();

      await showAlert({
        title: isEdit
          ? translation("alerts.ruleUpdated.title")
          : translation("alerts.ruleCreated.title"),
        message: isEdit
          ? translation("alerts.ruleUpdated.message")
          : translation("alerts.ruleCreated.message"),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Automations] save rule error:", err);

      await showAlert({
        title: translation("alerts.saveRuleError.title"),
        message: translation("alerts.saveRuleError.message"),
        tone: "danger",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRule(rule) {
    const ok = await confirm({
      title: translation("confirmDelete.title", { name: rule.name }),
      message: translation("confirmDelete.message"),
      confirmText: translation("confirmDelete.confirm"),
      cancelText: translation("confirmDelete.cancel"),
      tone: "danger",
    });

    if (!ok) return;

    try {
      await deleteAutomationRule(rule.id);

      await refreshAll();

      await showAlert({
        title: translation("alerts.ruleDeleted.title"),
        message: translation("alerts.ruleDeleted.message"),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Automations] delete rule error:", err);

      await showAlert({
        title: translation("alerts.deleteRuleError.title"),
        message: translation("alerts.deleteRuleError.message"),
        tone: "danger",
      });
    }
  }

  async function toggleRule(rule) {
    try {
      const { ok, data } = await setAutomationRuleActive(
        rule.id,
        !rule.is_active,
      );

      /* A Demo terminou (#209): não se ativa, aviso com "Ativar plano". */
      if (await promptPlanLimit(data)) return;

      if (data?.code === TRIGGER_NOT_AVAILABLE) {
        await showAlert({
          title: translation("modal.alerts.disabledTrigger.title"),
          message: translation("modal.alerts.disabledTrigger.message"),
          tone: "warning",
        });
        return;
      }

      if (!ok) {
        throw new Error(data?.error || "Failed to update automation rule");
      }

      await refreshAll();
    } catch (err) {
      console.warn("[Automations] toggle rule error:", err);

      await showAlert({
        title: translation("alerts.updateRuleError.title"),
        message: translation("alerts.updateRuleError.message"),
        tone: "danger",
      });
    }
  }

  async function toggleReadChainsFeature() {
    if (!orgId || readChainsSaving) return;

    const nextEnabled = !readChainsEnabled;

    setReadChainsSaving(true);

    try {
      setReadChainsEnabled(await saveReadChainsEnabled(orgId, nextEnabled));

      await showAlert({
        title: nextEnabled
          ? translation("readChains.enabledTitle")
          : translation("readChains.disabledTitle"),
        message: nextEnabled
          ? translation("readChains.enabledMessage")
          : translation("readChains.disabledMessage"),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Automations] read chain feature toggle error:", err);

      await showAlert({
        title: translation("readChains.errorTitle"),
        message: err.message || translation("readChains.errorMessage"),
        tone: "danger",
      });
    } finally {
      setReadChainsSaving(false);
    }
  }

  async function runAutomation(job) {
    try {
      await runAutomationJob(job, orgId);

      await refreshAll();
    } catch (err) {
      console.warn("[Automations] cron error:", err);
    }
  }

  return {
    rules,
    runs,
    materialized,
    assistants,
    assistantsById,
    ruleMap,
    loading,
    ruleModal: {
      open: modalOpen,
      rule: editingRule,
      saving,
      openNew: openNewRule,
      openEdit: openEditRule,
      close: closeRuleModal,
      save: handleSaveRule,
    },
    deleteRule: handleDeleteRule,
    toggleRule,
    readChains: {
      enabled: readChainsEnabled,
      saving: readChainsSaving,
      toggle: toggleReadChainsFeature,
    },
    runAutomation,
  };
}
