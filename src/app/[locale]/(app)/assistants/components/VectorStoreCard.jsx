"use client";

import { useTranslations } from "next-intl";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import { storeFileCounts } from "../lib/assistants.helpers";
import styles from "../assistants.module.css";
import VectorStoreCreateForm from "./VectorStoreCreateForm";
import VectorStoreEditor from "./VectorStoreEditor";
import VectorStoreSummary from "./VectorStoreSummary";

/* Cartão da coleção de ficheiros do assistente (#185). */
export default function VectorStoreCard({
  selected,
  vectorStore,
  draft,
  actions,
  limits,
  acceptFilesWithinLimit,
}) {
  const translation = useTranslations();
  const { can, lock } = usePermissions();

  const counts = storeFileCounts(
    limits,
    vectorStore,
    draft.removedFileIds,
    draft.editFiles,
  );

  return (
    <section className={`${styles.card} ${styles.paperCard}`}>
      {!selected.vectorStoreId ? (
        <VectorStoreCreateForm
          assistantName={selected.name}
          draft={draft}
          limits={limits}
          acceptFilesWithinLimit={acceptFilesWithinLimit}
          onCreate={actions.handleCreate}
        />
      ) : (
        <>
          <div className={styles.vectorHeader}>
            <h3 className={styles.cardSubtitle}>
              {translation("Assistants.vector.docCollection")}
            </h3>
            {!draft.isEditing && (
              <button
                type="button"
                className={styles.ghostBtn}
                onClick={actions.beginEdit}
                disabled={!vectorStore || !can(PERMISSIONS.ASSISTANTS_EDIT)}
                title={translation("Assistants.vector.editTitle")}
                {...lock(PERMISSIONS.ASSISTANTS_EDIT)}
              >
                {translation("Assistants.vector.edit")}
              </button>
            )}
          </div>

          {draft.isEditing ? (
            <VectorStoreEditor
              vectorStore={vectorStore}
              draft={draft}
              counts={counts}
              isSaving={actions.isSaving}
              acceptFilesWithinLimit={acceptFilesWithinLimit}
              onToggleRemoval={actions.toggleFileRemoval}
              onSave={actions.handleUpdate}
              onCancel={actions.cancelEdit}
            />
          ) : (
            <VectorStoreSummary
              vectorStore={vectorStore}
              counts={counts}
              onDelete={actions.handleDelete}
            />
          )}
        </>
      )}
    </section>
  );
}
