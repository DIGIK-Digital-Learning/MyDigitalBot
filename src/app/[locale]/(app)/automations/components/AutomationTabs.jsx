"use client";

import { useTranslations } from "next-intl";

import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import { AUTOMATION_TABS } from "../lib/automations.constants";
import styles from "../automations.module.css";

/* Separadores com o total de cada lista e o contador do plano (#186). */
export default function AutomationTabs({ tab, onTabChange, counts, usage, limit }) {
  const translation = useTranslations("Automations");
  const usageTranslation = useTranslations("Plans.usage");

  return (
    <div className={styles.activeFilters}>
      {AUTOMATION_TABS.map((key) => (
        <button
          key={key}
          className={`${styles.filterChip} ${
            tab === key ? styles.filterChipActive : ""
          }`}
          onClick={() => onTabChange(key)}
        >
          {translation(key)} ({counts[key]})
        </button>
      ))}

      {/* Contador do limite do plano ("6 / 20", #186), sempre à direita. */}
      <div className={styles.usageSlot}>
        <UsageCounter
          used={usage}
          limit={limit}
          label={usageTranslation("automationsLabel")}
          hint={usageTranslation("automationsHint")}
        />
      </div>
    </div>
  );
}
