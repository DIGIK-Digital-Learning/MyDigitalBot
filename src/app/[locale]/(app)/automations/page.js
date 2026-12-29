"use client";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import { SkeletonTable } from "@/app/components/Skeleton/Skeleton";
import useOrganization from "@/app/hooks/useOrganization";
import usePlanLimits from "@/app/hooks/usePlanLimits";

import AutomationTabs from "./components/AutomationTabs";
import AutomationsToolbar from "./components/AutomationsToolbar";
import DeliveriesTable from "./components/DeliveriesTable";
import QueueTable from "./components/QueueTable";
import ReadChainsCard from "./components/ReadChainsCard";
import { RuleModal } from "./components/RuleModal";
import RulesTable from "./components/RulesTable";
import useAutomations from "./hooks/useAutomations";
import { TRIGGER_OPTIONS } from "./lib/automations.constants";
import {
  filterDeliveries,
  filterQueueRuns,
  filterRules,
  safeJsonParse,
  selectQueueRuns,
} from "./lib/automations.helpers";
import styles from "./automations.module.css";

export default function AutomationsPage() {
  const { user, loading: authLoading } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const translation = useTranslations("Automations");

  const orgId = org?.id;

  /*
   * Limite de automações do plano (#186): contador "6 / 20" ao lado do botão
   * de criar, que fica desativado quando a conta está cheia.
   */
  const { limits: planLimits, usage: planUsage, reload: reloadPlanUsage } =
    usePlanLimits(orgId);
  const automationsFull =
    planLimits?.automations != null &&
    planUsage?.automations != null &&
    planUsage.automations >= planLimits.automations;

  const automations = useAutomations({
    orgId,
    ready: !authLoading && !orgLoading,
    reloadPlanUsage,
  });
  const { rules, runs, materialized, ruleMap, ruleModal } = automations;

  const [q, setQ] = useState("");
  const [tab, setTab] = useState("rules");

  // A tabela mostra o skeleton enquanto as listas carregam (#272).
  const tableLoading =
    authLoading || orgLoading || (Boolean(orgId) && automations.loading);

  const translatedTriggerOptions = useMemo(
    () =>
      TRIGGER_OPTIONS.map((option) => ({
        ...option,
        label: translation(option.labelKey),
        description: translation(option.descriptionKey),
      })),
    [translation],
  );

  const queueRuns = useMemo(() => selectQueueRuns(runs), [runs]);
  const filteredRules = useMemo(() => filterRules(rules, q), [q, rules]);
  const filteredQueueRuns = useMemo(
    () => filterQueueRuns(queueRuns, q, ruleMap),
    [q, queueRuns, ruleMap],
  );
  const filteredDeliveries = useMemo(
    () => filterDeliveries(materialized, q, ruleMap),
    [q, materialized, ruleMap],
  );

  return (
    <div className={styles.usersScreen}>
      <PageHeader
        title={translation("pageTitle")}
        subtitle={translation("pageSubtitle")}
      />

      <AutomationsToolbar
        q={q}
        onSearch={setQ}
        onRun={automations.runAutomation}
        automationsFull={automationsFull}
        automationsLimit={planLimits?.automations}
        onCreate={ruleModal.openNew}
      />

      <AutomationTabs
        tab={tab}
        onTabChange={setTab}
        counts={{
          rules: rules.length,
          queue: queueRuns.length,
          deliveries: materialized.length,
        }}
        usage={planUsage?.automations}
        limit={planLimits?.automations}
      />

      {tableLoading ? (
        <SkeletonTable columns={6} />
      ) : tab === "rules" ? (
        <RulesTable
          rules={filteredRules}
          assistantsById={automations.assistantsById}
          onToggle={automations.toggleRule}
          onEdit={ruleModal.openEdit}
          onDelete={automations.deleteRule}
        />
      ) : tab === "queue" ? (
        <QueueTable runs={filteredQueueRuns} ruleMap={ruleMap} />
      ) : (
        <DeliveriesTable items={filteredDeliveries} ruleMap={ruleMap} />
      )}

      <ReadChainsCard
        enabled={automations.readChains.enabled}
        saving={automations.readChains.saving}
        onToggle={automations.readChains.toggle}
      />

      <RuleModal
        open={ruleModal.open}
        onClose={ruleModal.close}
        onSave={ruleModal.save}
        assistants={automations.assistants}
        initialRule={ruleModal.rule}
        saving={ruleModal.saving}
        triggerOptions={translatedTriggerOptions}
        safeJsonParse={safeJsonParse}
      />
    </div>
  );
}
