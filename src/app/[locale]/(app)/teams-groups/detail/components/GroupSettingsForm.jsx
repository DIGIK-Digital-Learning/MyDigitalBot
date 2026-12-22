"use client";

import { useTranslations } from "next-intl";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../../teams-groups.module.css";

/* Nome do grupo e assistente que responde nele. */
export default function GroupSettingsForm({
  nameDraft,
  onNameChange,
  assistantDraft,
  onAssistantChange,
  assistants,
  saving,
  hasChanges,
  onSubmit,
}) {
  const translation = useTranslations();
  const { can, lock } = usePermissions();

  return (
    <form className={styles.card} onSubmit={onSubmit}>
      <h2 className={styles.cardTitle}>
        {translation("TeamsGroups.detail.settings")}
      </h2>

      <div className={styles.settingsGrid}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            {translation("TeamsGroups.detail.name")}
          </span>
          <input
            className={styles.input}
            value={nameDraft}
            maxLength={120}
            placeholder={translation("TeamsGroups.detail.namePlaceholder")}
            onChange={(e) => onNameChange(e.target.value)}
            disabled={!can(PERMISSIONS.TEAMS_GROUPS_EDIT)}
            {...lock(PERMISSIONS.TEAMS_GROUPS_EDIT)}
          />
          <span className={styles.fieldHint}>
            {translation("TeamsGroups.detail.nameHint")}
          </span>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            {translation("TeamsGroups.detail.assistant")}
          </span>
          <select
            className={styles.input}
            value={assistantDraft}
            onChange={(e) => onAssistantChange(e.target.value)}
            disabled={!can(PERMISSIONS.TEAMS_GROUPS_EDIT)}
            {...lock(PERMISSIONS.TEAMS_GROUPS_EDIT)}
          >
            {assistants.map((assistant) => (
              <option key={assistant.id} value={String(assistant.id)}>
                {assistant.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.cardActions}>
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={
            saving || !hasChanges || !can(PERMISSIONS.TEAMS_GROUPS_EDIT)
          }
          {...lock(PERMISSIONS.TEAMS_GROUPS_EDIT)}
        >
          {translation("TeamsGroups.detail.save")}
        </button>
      </div>
    </form>
  );
}
