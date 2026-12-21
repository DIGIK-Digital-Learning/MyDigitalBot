"use client";

import { Clock3, PlayCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../automations.module.css";
import CreateAutomationMenu from "./CreateAutomationMenu";

/* Pesquisa, trabalhos à mão e criar uma automação. */
export default function AutomationsToolbar({
  q,
  onSearch,
  onRun,
  automationsFull,
  automationsLimit,
  onCreate,
}) {
  const translation = useTranslations("Automations");
  const { can, lock } = usePermissions();

  return (
    <div className={styles.toolbarRow}>
      <div className={styles.searchWrap}>
        <span className={styles.searchIcon} aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
          >
            <circle cx="11" cy="11" r="7" strokeWidth="2" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth="2" />
          </svg>
        </span>
        <input
          className={styles.searchInputXL}
          placeholder={translation("searchAutomations")}
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          aria-label={translation("searchAutomations")}
        />
      </div>

      <div className={styles.toolbarRight}>
        <button
          type="button"
          className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
          onClick={() => onRun("inactivity")}
          disabled={!can(PERMISSIONS.AUTOMATIONS_RUN)}
          {...lock(PERMISSIONS.AUTOMATIONS_RUN)}
        >
          <Clock3 size={16} />
          <span>{translation("runInactivity")}</span>
        </button>

        <button
          type="button"
          className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
          onClick={() => onRun("materialize")}
          disabled={!can(PERMISSIONS.AUTOMATIONS_RUN)}
          {...lock(PERMISSIONS.AUTOMATIONS_RUN)}
        >
          <PlayCircle size={16} />
          <span>{translation("materialize")}</span>
        </button>

        <CreateAutomationMenu
          full={automationsFull}
          limit={automationsLimit}
          onCreate={onCreate}
        />
      </div>
    </div>
  );
}
