"use client";

import { useTranslations } from "next-intl";

import FilePickerButton from "@/app/components/FilePickerButton/FilePickerButton";
import UsageCounter from "@/app/components/UsageCounter/UsageCounter";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { ASSISTANT_FILE_ACCEPT } from "@/lib/uploads/assistantFiles";

import { newStoreFilesLimit } from "../lib/assistants.helpers";
import styles from "../assistants.module.css";

/* Assistente ainda sem coleção: nome, ficheiros e criar. */
export default function VectorStoreCreateForm({
  assistantName,
  draft,
  limits,
  acceptFilesWithinLimit,
  onCreate,
}) {
  const translation = useTranslations();
  const { can, lock } = usePermissions();

  return (
    <>
      <h3 className={styles.cardSubtitle}>
        {translation("Assistants.vector.create")}
      </h3>
      <label className={styles.label}>
        {translation("Assistants.vector.collectionName")}
      </label>
      <input
        className={styles.input}
        value={draft.vsName}
        onChange={(e) => draft.setVsName(e.target.value)}
        disabled={!can(PERMISSIONS.ASSISTANTS_EDIT)}
        placeholder={`${translation(
          "Assistants.vector.collectionNamePlaceholder",
        )} ${assistantName}`}
      />
      <div className={styles.filesLabelRow}>
        <label className={styles.label}>
          {translation("Assistants.vector.chooseFiles")}
        </label>
        {/* Coleção nova: os escolhidos sobre o limite ("2 / 5"). */}
        <UsageCounter
          used={draft.vsFiles.length}
          limit={newStoreFilesLimit(limits)}
          label={translation("Plans.usage.filesLabel")}
          hint={translation("Plans.usage.filesHint")}
        />
      </div>
      <FilePickerButton
        accept={ASSISTANT_FILE_ACCEPT}
        multiple
        files={draft.vsFiles}
        onChange={async (e) => {
          const input = e.target;
          const picked = Array.from(input.files || []);

          /* Coleção nova: ainda não tem ficheiros. */
          if (!(await acceptFilesWithinLimit(picked, 0, 0))) {
            input.value = "";
            draft.setVsFiles([]);
            return;
          }

          draft.setVsFiles(picked);
        }}
      />
      <div className={styles.rowEnd}>
        <button
          className={styles.ctaPrimary}
          onClick={onCreate}
          disabled={
            !draft.vsName.trim() ||
            draft.vsFiles.length === 0 ||
            !can(PERMISSIONS.ASSISTANTS_EDIT)
          }
          {...lock(PERMISSIONS.ASSISTANTS_EDIT)}
        >
          {translation("Assistants.vector.createAndAttach")}
        </button>
      </div>
    </>
  );
}
