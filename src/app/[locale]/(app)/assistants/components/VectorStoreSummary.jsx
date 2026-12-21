"use client";

import { useTranslations } from "next-intl";

import RowAction from "@/app/components/RowAction/RowAction";
import UsageCounter from "@/app/components/UsageCounter/UsageCounter";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../assistants.module.css";

/* Coleção em leitura: nome, quantidade, ficheiros e eliminar. */
export default function VectorStoreSummary({ vectorStore, counts, onDelete }) {
  const translation = useTranslations();
  const { can, lock } = usePermissions();

  return (
    <>
      <div className={styles.metaGrid}>
        {vectorStore && (
          <>
            <div>
              <span className={styles.metaLabel}>
                {translation("Assistants.vector.collectionTitle")}
              </span>
              <span>{vectorStore.storeName}</span>
            </div>
            <div>
              <span className={styles.metaLabel}>
                {translation("Assistants.vector.quantity")}
              </span>
              {/* "3 / 5" com limite no plano; sem limite, só o número. */}
              {counts.limit !== null ? (
                <UsageCounter
                  used={counts.existing}
                  limit={counts.limit}
                  label={translation("Plans.usage.filesLabel")}
                  hint={translation("Plans.usage.filesHint")}
                />
              ) : (
                <span>{counts.existing}</span>
              )}
            </div>
          </>
        )}
      </div>

      {vectorStore?.files?.length ? (
        <div className={styles.vectorFilesReadOnly}>
          <span className={styles.metaLabel}>
            {translation("Assistants.vector.filenames")}
          </span>
          <ul className={styles.vectorFileList}>
            {vectorStore.files.map((file) => (
              <li key={file.id} className={styles.vectorFileRow}>
                <span>{file.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={styles.rowEnd}>
        <RowAction
          kind="delete"
          label={translation("Common.delete")}
          onClick={onDelete}
          disabled={!can(PERMISSIONS.ASSISTANTS_EDIT)}
          {...lock(PERMISSIONS.ASSISTANTS_EDIT)}
        />
      </div>
    </>
  );
}
