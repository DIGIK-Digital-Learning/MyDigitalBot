"use client";

import { CalendarClock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import {
  formatDateTime,
  summarizeMaterializedMessage,
  triggerLabelKey,
} from "../lib/automations.helpers";
import styles from "../automations.module.css";
import RunStatusChip from "./RunStatusChip";

/* Execuções que já passaram a envio agendado. */
export default function DeliveriesTable({ items, ruleMap }) {
  const locale = useLocale();
  const translation = useTranslations("Automations");

  return (
    <div className={styles.tableCard}>
      <div className={styles.table}>
        <div className={`${styles.row} ${styles.header}`}>
          <div className={styles.cellHead}>{translation("rulesTable.rule")}</div>
          <div className={styles.cellHead}>{translation("rulesTable.user")}</div>
          <div className={styles.cellHead}>
            {translation("rulesTable.channel")}
          </div>
          <div className={styles.cellHead}>
            {translation("rulesTable.scheduledFor")}
          </div>
          <div className={styles.cellHead}>
            {translation("rulesTable.broadcastStatus")}
          </div>
          <div className={styles.cellHead}>
            {translation("rulesTable.message")}
          </div>
        </div>

        {items.map((item, i) => {
          const rule = ruleMap.get(item.rule_id);
          const broadcastStatus = item.scheduled_broadcast?.status || item.status;

          return (
            <div
              key={item.id}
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
                    {translation(triggerLabelKey(item.trigger_type))}
                  </div>
                </div>
              </div>

              <div className={styles.cellPhone}>
                {item.user_row?.name || translation("userFallback", { id: item.user_id })}
              </div>

              <div className={styles.cellPhone}>
                {item.scheduled_broadcast?.channel || item.channel}
              </div>

              <div className={styles.cellPhone}>
                {formatDateTime(
                  item.scheduled_broadcast?.scheduled_for || item.scheduled_for,
                  locale,
                )}
              </div>

              <div className={styles.cellPhone}>
                <RunStatusChip status={broadcastStatus} />
              </div>

              <div className={styles.cellTags}>
                <div
                  className={styles.messagePreview}
                  title={summarizeMaterializedMessage(item)}
                >
                  {summarizeMaterializedMessage(item)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
