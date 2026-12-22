"use client";

import { useLocale, useTranslations } from "next-intl";

import { dateLocale } from "@/i18n/dateLocale";
import CharCounter from "@/app/components/CharCounter/CharCounter";
import RowAction from "@/app/components/RowAction/RowAction";
import usePermissions from "@/app/PermissionsContext";
import { assistantTextLimits } from "@/lib/assistants/assistantTextLimits";
import { PERMISSIONS } from "@/lib/auth/permissions";

import { instructionsLimits } from "../lib/assistants.helpers";
import styles from "../assistants.module.css";

/* Cartão azul do assistente: ver, editar, guardar e eliminar. */
export default function AssistantDetailsCard({ selected, editor, limits }) {
  const locale = useLocale();
  const translation = useTranslations();
  const { can, lock } = usePermissions();
  const { isEditing, draft, isSaving, handleChange } = editor;

  const instructions = instructionsLimits(limits, selected, draft);

  // helpers to read either draft (editing) or selected (read-only)
  const read = (key, fallback = "") =>
    (isEditing ? draft?.[key] : selected?.[key]) ?? fallback;

  /*
   * Título até 80 caracteres e descrição até 200. Um assistente gravado
   * antes destes limites fica com o tamanho que já tinha, mas não cresce.
   */
  const textLimits = assistantTextLimits(selected ?? {});

  return (
    /* Keep the blue card; only invert inputs when editing */
    <section
      className={`${styles.card} ${styles.primaryCard} ${
        isEditing ? styles.editing : ""
      }`}
    >
      <div className={styles.cardTitleRow}>
        {isEditing ? (
          <input
            className={styles.inputTitle}
            value={read("name")}
            maxLength={textLimits.name}
            onChange={(e) => handleChange("name", e.target.value)}
          />
        ) : (
          <h2 className={styles.cardTitle}>{selected.name}</h2>
        )}
      </div>

      {isEditing ? (
        <>
          <CharCounter
            length={String(read("name")).length}
            limit={textLimits.name}
          />
          <span className={styles.fieldLabel}>
            {translation("Assistants.details.descriptionLabel")}
          </span>
          <input
            className={styles.inputSub}
            value={read("description")}
            maxLength={textLimits.description}
            onChange={(e) => handleChange("description", e.target.value)}
            placeholder={translation("Assistants.details.descriptionPlaceholder")}
          />
          <CharCounter
            length={String(read("description")).length}
            limit={textLimits.description}
          />
          <span className={styles.fieldLabel}>
            {translation("Assistants.details.instructionsLabel")}
          </span>
          <textarea
            className={styles.instructionsInput}
            value={read("instructions")}
            onChange={(e) => handleChange("instructions", e.target.value)}
            placeholder={translation(
              "Assistants.details.instructionsPlaceholder",
            )}
          />
          <CharCounter
            length={instructions.draftLength}
            limit={instructions.limit}
            planLimit={instructions.planLimit}
          />
        </>
      ) : (
        <>
          {selected.description && (
            <>
              <span className={styles.fieldLabel}>
                {translation("Assistants.details.descriptionLabel")}
              </span>
              <p className={styles.subdued}>{selected.description}</p>
            </>
          )}
          <span className={styles.fieldLabel}>
            {translation("Assistants.details.instructionsLabel")}
          </span>
          <div className={styles.instructionsPaper}>
            {selected.instructions || (
              <span className={styles.paperEmpty}>
                {translation("Assistants.details.noInstructions")}
              </span>
            )}
          </div>
        </>
      )}

      {/* Meta + Actions */}
      <div className={styles.metaBar}>
        <div className={styles.metaGrid}>
          <div>
            <span className={styles.metaLabel}>
              {translation("Assistants.details.createdAt")}
            </span>
            <span>{new Date(selected.created_at).toLocaleString(dateLocale(locale))}</span>
          </div>
        </div>

        <div className={styles.actionsRow}>
          {isEditing ? (
            <>
              <button
                className={styles.ctaPrimary}
                disabled={isSaving || instructions.tooLong}
                onClick={editor.handleSave}
              >
                {isSaving
                  ? translation("Assistants.details.saving")
                  : translation("Assistants.details.save")}
              </button>
              <button className={styles.ghostBtn} onClick={editor.cancelEdit}>
                {translation("Common.cancel")}
              </button>
            </>
          ) : (
            <>
              {/* #238: o mesmo Editar e Eliminar das outras páginas. */}
              <RowAction
                kind="edit"
                label={translation("Assistants.details.edit")}
                onClick={editor.startEdit}
                disabled={!can(PERMISSIONS.ASSISTANTS_EDIT)}
                {...lock(PERMISSIONS.ASSISTANTS_EDIT)}
              />
              <RowAction
                kind="delete"
                label={translation("Assistants.details.delete")}
                onClick={editor.handleDelete}
                disabled={!can(PERMISSIONS.ASSISTANTS_DELETE)}
                {...lock(PERMISSIONS.ASSISTANTS_DELETE)}
              />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
