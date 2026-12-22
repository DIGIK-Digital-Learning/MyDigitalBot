"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import UsageCounter from "@/app/components/UsageCounter/UsageCounter";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../assistants.module.css";
import { ListSkeleton } from "./AssistantsSkeleton";

/* Coluna da esquerda: os assistentes, o contador do plano e criar. */
export default function AssistantsList({
  assistants,
  selectedId,
  onSelect,
  isListLoading,
  usage,
  limits,
  plan,
  assistantsFull,
  canCreate,
  onCreate,
}) {
  const translation = useTranslations();
  const { can, lock } = usePermissions();

  return (
    <aside className={styles.listCol}>
      <div className={styles.listHeader}>
        <span>{translation("Assistants.myAssistants")}</span>
        <UsageCounter
          used={usage?.assistants}
          limit={limits?.assistants}
          label={translation("Plans.usage.assistantsLabel")}
          hint={translation("Plans.usage.assistantsHint")}
        />
      </div>

      <div className={styles.list}>
        {assistants.map((a) => (
          <button
            key={a.id}
            className={`${styles.listItem} ${
              a.id === selectedId ? styles.listItemActive : ""
            }`}
            onClick={() => onSelect(a.id)}
          >
            <span className={styles.listItemName}>{a.name}</span>
          </button>
        ))}

        {!assistants.length &&
          (isListLoading ? (
            <ListSkeleton label={translation("Assistants.loading")} />
          ) : (
            <div className={styles.emptyState}>
              <p>{translation("Assistants.empty")}</p>
            </div>
          ))}
      </div>

      <div className={styles.listFooter}>
        <button
          className={styles.ctaPrimary}
          onClick={onCreate}
          disabled={!canCreate || assistantsFull || !can(PERMISSIONS.ASSISTANTS_EDIT)}
          title={
            assistantsFull
              ? translation("Plans.limits.assistants", {
                  plan: plan?.name ?? "",
                  limit: limits.assistants,
                })
              : translation("Assistants.createAssistant")
          }
          {...lock(PERMISSIONS.ASSISTANTS_EDIT)}
        >
          <Plus size={16} aria-hidden />
          {translation("Assistants.createAssistant")}
        </button>
        {/* No limite, diz porquê o botão está desativado (sem depender do rato). */}
        {assistantsFull && (
          <p className={styles.limitNote}>
            {translation("Plans.limits.assistants", {
              plan: plan?.name ?? "",
              limit: limits.assistants,
            })}
          </p>
        )}
      </div>
    </aside>
  );
}
