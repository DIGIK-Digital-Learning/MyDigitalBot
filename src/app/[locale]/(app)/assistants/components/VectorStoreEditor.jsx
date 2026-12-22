"use client";

import { Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";

import FilePickerButton from "@/app/components/FilePickerButton/FilePickerButton";
import RowAction from "@/app/components/RowAction/RowAction";
import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import styles from "../assistants.module.css";

/* Edição da coleção: nome, ficheiros a tirar e ficheiros novos. */
export default function VectorStoreEditor({
  vectorStore,
  draft,
  counts,
  isSaving,
  acceptFilesWithinLimit,
  onToggleRemoval,
  onSave,
  onCancel,
}) {
  const translation = useTranslations();

  return (
    <div className={styles.vectorEditor}>
      <label className={styles.label} htmlFor="vector-store-name">
        {translation("Assistants.vector.collectionName")}
      </label>
      <input
        id="vector-store-name"
        className={styles.input}
        value={draft.draftName}
        onChange={(e) => draft.setDraftName(e.target.value)}
        placeholder={translation("Assistants.vector.storeNamePlaceholder")}
      />

      <p className={styles.helperText}>
        {translation("Assistants.vector.replaceHelp")}
      </p>

      <div>
        <div className={styles.filesLabelRow}>
          <span className={styles.metaLabel}>
            {translation("Assistants.vector.filenames")}
          </span>
          <UsageCounter
            used={counts.afterEdit}
            limit={counts.limit}
            label={translation("Plans.usage.filesLabel")}
            hint={translation("Plans.usage.filesHint")}
          />
        </div>
        {vectorStore?.files?.length ? (
          <ul className={styles.vectorFileList}>
            {vectorStore.files.map((file) => {
              const isMarkedForRemoval = draft.removedFileIds.includes(
                Number(file.id),
              );

              return (
                <li
                  key={file.id}
                  className={`${styles.vectorFileRow} ${
                    isMarkedForRemoval ? styles.vectorFileRemoved : ""
                  }`}
                >
                  <span>{file.name}</span>
                  {/* Só se tira ao guardar: até lá, desfaz-se. */}
                  <RowAction
                    kind={isMarkedForRemoval ? "keep" : "remove"}
                    icon={isMarkedForRemoval ? Undo2 : undefined}
                    className={styles.fileActionBtn}
                    label={translation(
                      isMarkedForRemoval
                        ? "Assistants.vector.keep"
                        : "Assistants.vector.remove",
                    )}
                    onClick={() => onToggleRemoval(file.id)}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.helperText}>
            {translation("Assistants.vector.noFiles")}
          </p>
        )}
      </div>

      <label className={styles.label} htmlFor="vector-store-edit-files">
        {translation("Assistants.vector.addFiles")}
      </label>
      <FilePickerButton
        id="vector-store-edit-files"
        multiple
        files={draft.editFiles}
        onChange={async (e) => {
          const input = e.target;
          const picked = Array.from(input.files || []);
          const existing = vectorStore?.files?.length ?? 0;

          /* Ficam os existentes menos os marcados para tirar. */
          const kept = existing - draft.removedFileIds.length;

          if (!(await acceptFilesWithinLimit(picked, existing, kept))) {
            input.value = "";
            draft.setEditFiles([]);
            return;
          }

          draft.setEditFiles(picked);
        }}
      />

      {draft.editFiles.length > 0 && (
        <div>
          <span className={styles.metaLabel}>
            {translation("Assistants.vector.newFiles")}
          </span>
          <ul className={styles.vectorFileList}>
            {draft.editFiles.map((file) => (
              <li
                key={`${file.name}-${file.size}-${file.lastModified}`}
                className={styles.vectorFileRow}
              >
                <span>{file.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.rowEnd}>
        <button
          type="button"
          className={styles.ctaPrimary}
          onClick={onSave}
          disabled={isSaving || !draft.draftName.trim()}
        >
          {isSaving
            ? translation("Assistants.vector.saving")
            : translation("Assistants.vector.save")}
        </button>
        <button
          type="button"
          className={styles.ghostBtn}
          onClick={onCancel}
          disabled={isSaving}
        >
          {translation("Common.cancel")}
        </button>
      </div>
    </div>
  );
}
