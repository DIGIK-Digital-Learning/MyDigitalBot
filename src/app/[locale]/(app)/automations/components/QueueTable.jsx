"use client";

import { CalendarClock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import {
  formatDateTime,
  summarizeQueueDetails,
  triggerLabelKey,
} from "../lib/automations.helpers";
import useServerMessage from "@/app/hooks/useServerMessage";
import styles from "../automations.module.css";
import RunStatusChip from "./RunStatusChip";

/* Execuções das regras ainda na fila. */
export default function QueueTable({ runs, ruleMap }) {
  const locale = useLocale();
  const serverMessage = useServerMessage();
  const translation = useTranslations("Automations");

  return (
    <div className={styles.tableCard}>
      <div className={styles.table}>
        <div className={`${styles.row} ${styles.header}`}>
          <div className={styles.cellHead}>{translation("rulesTable.rule")}</div>
          <div className={styles.cellHead}>
            {translation("rulesTable.trigger")}
          </div>
          <div className={styles.cellHead}>
            {translation("rulesTable.channel")}
          </div>
          <div className={styles.cellHead}>{translation("rulesTable.dueAt")}</div>
          <div className={styles.cellHead}>
            {translation("rulesTable.runStatus")}
          </div>
          <div className={styles.cellHead}>
            {translation("rulesTable.queueDetails")}
          </div>
        </div>

        {runs.map((run, i) => {
          const rule = ruleMap.get(run.rule_id);
          const details = serverMessage(summarizeQueueDetails(run));

          return (
            <div
              key={run.id}
              className={`${styles.row} ${i % 2 ? styles.rowAlt : ""}`}
            >
              <div className={styles.cellName}>
                <div className={styles.avatar}>
                  <CalendarClock size={16} />
                </div>
                <div className={styles.nameBlock}>
                  <div className={styles.name}>
                    {rule?.name || translation("deletedRule")}
                  </div>
                  <div className={styles.subline}>
                    {run.user_row?.name || translation("userFallback", { id: run.user_id })}
                  </div>
                </div>
              </div>

              <div className={styles.cellPhone}>
                {translation(triggerLabelKey(run.trigger_type))}
              </div>

              <div className={styles.cellPhone}>{run.channel}</div>

              <div className={styles.cellPhone}>
                {formatDateTime(run.scheduled_for, locale)}
              </div>

              <div className={styles.cellPhone}>
                <RunStatusChip status={run.status} />
              </div>

              <div className={styles.cellTags}>
                <div
                  className={styles.messagePreview}
                  title={details}
                >
                  {details}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
