import { TYPE_NAME_MAX_LENGTH } from "../lib/userTypes.helpers";
import settingsStyles from "../../settings.module.css";
import styles from "../userTypes.module.css";
import PermissionTree from "./PermissionTree";

/* O tipo aberto: nome e árvore de permissões (só de leitura nos predefinidos). */
export default function UserTypeEditor({ t, editor, allowed }) {
  const { editing, saving } = editor;

  return (
    <form className={styles.editor} onSubmit={editor.save}>
      <div className={styles.editorHeader}>
        <h3>
          {editing.readOnly
            ? t("editor.viewTitle", { name: editing.name })
            : editing.typeId
              ? t("editor.editTitle")
              : t("editor.newTitle")}
        </h3>
        {editing.readOnly ? <p>{t("editor.systemHint")}</p> : <p>{t("editor.hint")}</p>}
      </div>

      {editing.readOnly ? null : (
        <label className={settingsStyles.field}>
          <span>{t("editor.name")}</span>
          <input
            value={editing.name}
            onChange={(event) => editor.update({ name: event.target.value })}
            placeholder={t("editor.namePlaceholder")}
            maxLength={TYPE_NAME_MAX_LENGTH}
            required
            disabled={saving}
          />
        </label>
      )}

      <PermissionTree
        selected={editing.selected}
        allowed={allowed}
        readOnly={editing.readOnly || saving}
        onChange={(selected) => editor.update({ selected })}
      />

      <div className={styles.editorActions}>
        <button
          type="button"
          className={settingsStyles.secondaryButton}
          onClick={editor.close}
          disabled={saving}
        >
          {editing.readOnly ? t("editor.close") : t("editor.cancel")}
        </button>
        {editing.readOnly ? null : (
          <button
            type="submit"
            className={settingsStyles.primaryButton}
            disabled={saving || !editing.name.trim() || editing.selected.size === 0}
          >
            {saving ? t("editor.saving") : t("editor.save")}
          </button>
        )}
      </div>
    </form>
  );
}
