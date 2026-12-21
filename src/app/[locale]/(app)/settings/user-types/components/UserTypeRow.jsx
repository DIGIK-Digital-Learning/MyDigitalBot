import { Copy } from "lucide-react";

import RowAction, { RowActions } from "@/app/components/RowAction/RowAction";

import styles from "../userTypes.module.css";

/* Um tipo: nome, permissões, pessoas e as ações que se podem fazer. */
export default function UserTypeRow({ type, userTypes }) {
  const { t, limitReached } = userTypes;
  const editing = userTypes.editor.editing;
  const rowBusy = userTypes.busyId === type.id;
  const isAdminType = type.key === "admin";
  const canDuplicate = !isAdminType && !limitReached && !editing;
  const inUse = type.memberCount > 0;

  return (
    <tr>
      <td>
        <span className={styles.typeName}>{userTypes.typeLabel(type)}</span>
        {type.isSystem ? <span className={styles.badgeMuted}>{t("table.system")}</span> : null}
      </td>
      <td>{userTypes.permissionCount(type)}</td>
      <td>{type.memberCount}</td>
      <td>
        <RowActions label={t("table.actions")}>
          {type.isSystem ? (
            <RowAction kind="view" label={t("actions.view")} onClick={() => userTypes.openView(type)} />
          ) : (
            <RowAction
              kind="edit"
              label={t("actions.edit")}
              onClick={() => userTypes.openEdit(type)}
              disabled={rowBusy || !type.canAssign || Boolean(editing)}
              title={type.canAssign ? undefined : t("errors.NOT_ALLOWED")}
            />
          )}
          {isAdminType ? null : (
            <RowAction
              kind="duplicate"
              icon={Copy}
              label={t("actions.duplicate")}
              onClick={() => userTypes.openDuplicate(type)}
              disabled={rowBusy || !canDuplicate}
              title={limitReached ? t("errors.TYPE_LIMIT_REACHED") : undefined}
            />
          )}
          {type.isSystem ? null : (
            <RowAction
              kind="delete"
              label={t("actions.delete")}
              onClick={() => userTypes.remove(type)}
              disabled={rowBusy || inUse || !type.canAssign || Boolean(editing)}
              title={inUse ? t("errors.TYPE_IN_USE") : undefined}
            />
          )}
        </RowActions>
      </td>
    </tr>
  );
}
