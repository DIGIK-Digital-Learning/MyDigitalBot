"use client";

import { ToggleLeft, ToggleRight } from "lucide-react";
import { useTranslations } from "next-intl";

import RowAction, { RowActions } from "@/app/components/RowAction/RowAction";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { isTriggerAvailable } from "@/lib/automations/triggers";

import {
  delayLabel,
  safeJsonParse,
  triggerLabelKey,
} from "../lib/automations.helpers";
import styles from "../automations.module.css";
import { triggerIcon } from "./triggerIcons";

export default function RulesTable({
  rules,
  assistantsById,
  onToggle,
  onEdit,
  onDelete,
}) {
  const translation = useTranslations("Automations");
  const commonTranslation = useTranslations("Common");
  const { can, lock } = usePermissions();

  return (
    <div className={styles.tableCard}>
      <div className={styles.table}>
        <div className={`${styles.row} ${styles.header}`}>
          <div className={styles.cellHead}>{translation("rulesTable.name")}</div>
          <div className={styles.cellHead}>
            {translation("rulesTable.trigger")}
          </div>
          <div className={styles.cellHead}>
            {translation("rulesTable.channel")}
          </div>
          <div className={styles.cellHead}>{translation("rulesTable.delay")}</div>
          <div className={styles.cellHead}>
            {translation("rulesTable.assistant")}
          </div>
          <div className={styles.cellHead}>
            {translation("rulesTable.message")}
          </div>
          <div className={styles.cellHeadRight} />
        </div>

        {rules.map((rule, i) => {
          const assistant = rule.assistant_id
            ? assistantsById.get(Number(rule.assistant_id))
            : null;
          const payload = safeJsonParse(rule.payload, {});
          const TriggerIcon = triggerIcon(rule.trigger_type);
          const delay = delayLabel(rule.delay_minutes);

          return (
            <div
              key={rule.id}
              className={`${styles.row} ${i % 2 ? styles.rowAlt : ""}`}
            >
              <div className={styles.cellName}>
                <div className={styles.avatar}>
                  <TriggerIcon size={16} />
                </div>
                <div className={styles.nameBlock}>
                  <div className={styles.name}>{rule.name}</div>
                  <div className={styles.subline}>
                    {rule.is_active
                      ? translation("rulesTable.active")
                      : translation("rulesTable.paused")}
                  </div>
                </div>
              </div>

              <div className={styles.cellPhone}>
                {translation(triggerLabelKey(rule.trigger_type))}
                {isTriggerAvailable(rule.trigger_type)
                  ? null
                  : ` (${translation("modal.comingSoon")})`}
              </div>

              <div className={styles.cellPhone}>{rule.channel}</div>

              <div className={`${styles.cellPhone} ${styles.cellDelay}`}>
                {translation(`rulesTable.delayLabels.${delay.key}`, delay.values)}
              </div>

              <div className={styles.cellPhone}>
                {assistant?.name || translation("rulesTable.any")}
              </div>

              <div className={styles.cellTags}>
                <div
                  className={styles.messagePreview}
                  title={payload.message || "-"}
                >
                  {payload.message || "-"}
                </div>
              </div>

              <div className={styles.cellKebab}>
                {/* #238: o mesmo aspeto e o mesmo texto que nas outras páginas. */}
                <RowActions label={commonTranslation("actions")}>
                  <RowAction
                    kind="toggle"
                    icon={rule.is_active ? ToggleRight : ToggleLeft}
                    label={
                      rule.is_active
                        ? translation("rulesTable.pause")
                        : translation("rulesTable.activate")
                    }
                    onClick={() => onToggle(rule)}
                    disabled={!can(PERMISSIONS.AUTOMATIONS_EDIT)}
                    {...lock(PERMISSIONS.AUTOMATIONS_EDIT)}
                  />
                  <RowAction
                    kind="edit"
                    label={translation("rulesTable.edit")}
                    onClick={() => onEdit(rule)}
                    disabled={!can(PERMISSIONS.AUTOMATIONS_EDIT)}
                    {...lock(PERMISSIONS.AUTOMATIONS_EDIT)}
                  />
                  <RowAction
                    kind="delete"
                    label={translation("rulesTable.delete")}
                    onClick={() => onDelete(rule)}
                    disabled={!can(PERMISSIONS.AUTOMATIONS_EDIT)}
                    {...lock(PERMISSIONS.AUTOMATIONS_EDIT)}
                  />
                </RowActions>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
