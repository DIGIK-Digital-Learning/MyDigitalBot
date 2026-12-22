"use client";

import PillSelect from "@/app/components/PillSelect/PillSelect";
import RowAction, { RowActions } from "@/app/components/RowAction/RowAction";
import { rowClickHandler } from "@/app/components/RowAction/rowClick";
import UsageCounter from "@/app/components/UsageCounter/UsageCounter";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import { initial, rowAssistantOptions, splitTags } from "../lib/users.helpers";
import styles from "../users.module.css";

const CHANNELS = ["whatsapp", "teams"];
const channelLabel = (channel) => (channel === "whatsapp" ? "WhatsApp" : "Teams");

/* Uma linha da lista: clicar nela faz o mesmo que «Ver». */
export default function UsersTableRow({
  translation,
  user: u,
  index,
  checked,
  onToggle,
  maxTags,
  weeklyUsage,
  weeklyHint,
  assistants,
  onAssistantChange,
  onView,
  onEdit,
  onDelete,
}) {
  const { can, lock } = usePermissions();
  const { shown, extra } = splitTags(u.tags, maxTags);

  return (
    <div
      className={`${styles.row} ${styles.rowClickable} ${index % 2 ? styles.rowAlt : ""}`}
      onClick={rowClickHandler(() => onView(u))}
    >
      <div className={styles.cellChk}>
        <label className={styles.chkWrap}>
          <input type="checkbox" checked={checked} onChange={() => onToggle(u.id)} />
          <span className={styles.chkFake} />
        </label>
      </div>

      <div className={styles.cellName}>
        <div className={styles.avatar}>{initial(u.name)}</div>
        <div className={styles.nameBlock}>
          <div className={styles.name}>{u.name}</div>
          <div className={styles.subline}>{u.email || ""}</div>
        </div>
      </div>

      <div className={styles.cellPhone}>{u.phoneNational || u.phone || "—"}</div>

      <div className={styles.cellWeek} title={weeklyHint}>
        {weeklyUsage.limit !== null &&
          CHANNELS.map((channel) => (
            <span key={channel} className={styles.weekLine}>
              <span className={styles.weekChannel}>{channelLabel(channel)}</span>
              <UsageCounter
                used={weeklyUsage.usage[u.id]?.[channel] ?? 0}
                limit={weeklyUsage.limit}
                label={translation("Plans.usage.weeklyLabel", {
                  channel: channelLabel(channel),
                })}
              />
            </span>
          ))}
      </div>

      <div className={styles.cellTags}>
        {shown.map((t) => (
          <span key={t} className={styles.chip} title={t}>
            {t}
          </span>
        ))}
        {extra > 0 && <span className={`${styles.chip} ${styles.chipDark}`}>+{extra}</span>}
      </div>

      <div className={styles.cellAssistant}>
        <PillSelect
          value={u.assistantId}
          options={rowAssistantOptions(u, assistants)}
          onChange={(newAssistantId) => onAssistantChange(u, newAssistantId)}
          disabled={!can(PERMISSIONS.USERS_EDIT)}
        />
        {u.assistantIds.length > 1 && (
          <span
            className={styles.assistantExtra}
            title={translation("UserAssistants.extraTitle", {
              count: u.assistantIds.length,
            })}
          >
            +{u.assistantIds.length - 1}
          </span>
        )}
      </div>

      <div className={styles.cellKebab}>
        {/* #238: sempre visíveis (antes só ao passar o rato). */}
        <RowActions label={translation("Common.actions")}>
          <RowAction
            kind="view"
            label={translation("Users.row.view")}
            onClick={() => onView(u)}
            className={styles.rowAction}
          />
          <RowAction
            kind="edit"
            label={translation("Users.row.edit")}
            onClick={() => onEdit(u)}
            className={styles.rowAction}
            disabled={!can(PERMISSIONS.USERS_EDIT)}
            {...lock(PERMISSIONS.USERS_EDIT)}
          />
          <RowAction
            kind="delete"
            label={translation("Users.row.delete")}
            onClick={() => onDelete(u)}
            className={styles.rowAction}
            disabled={!can(PERMISSIONS.USERS_DELETE)}
            {...lock(PERMISSIONS.USERS_DELETE)}
          />
        </RowActions>
      </div>
    </div>
  );
}
