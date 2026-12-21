import { MailPlus } from "lucide-react";

import RowAction, { RowActions } from "@/app/components/RowAction/RowAction";
import { PERMISSIONS } from "@/lib/auth/permissions";

import { memberLockReason } from "../lib/team.helpers";
import styles from "../team.module.css";

/* Uma pessoa da equipa: email, tipo, estado, última entrada e ações. */
export default function TeamMemberRow({ member, team }) {
  const { t, canManage, lock, assignableTypes, typeLabel } = team;
  const lockedKey = memberLockReason(member);
  const locked = Boolean(lockedKey);
  const rowBusy = team.busyId === member.id;
  const disabled = rowBusy || !canManage;

  return (
    <tr>
      <td>
        <span className={styles.email}>{member.email ?? "—"}</span>
        {member.isOwner ? <span className={styles.badge}>{t("owner")}</span> : null}
        {member.isYou ? <span className={styles.badgeMuted}>{t("you")}</span> : null}
      </td>
      <td>
        {locked ? (
          <span title={t(lockedKey)}>{team.memberTypeLabel(member)}</span>
        ) : (
          <select
            className={styles.typeSelect}
            aria-label={t("table.type")}
            value={member.typeId}
            onChange={(event) => team.changeType(member, Number(event.target.value))}
            disabled={disabled}
            {...lock(PERMISSIONS.TEAM_MANAGE)}
          >
            {assignableTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {typeLabel(type)}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>
        <span className={member.pending ? styles.pending : styles.active}>
          {member.pending ? t("status.pending") : t("status.active")}
        </span>
      </td>
      <td>{team.formatDate(member.lastSignInAt)}</td>
      <td>
        {locked ? null : (
          <RowActions label={t("table.actions")}>
            {member.pending ? (
              <RowAction
                kind="resend"
                icon={MailPlus}
                label={t("resend.action")}
                onClick={() => team.resend(member)}
                disabled={disabled}
                {...lock(PERMISSIONS.TEAM_MANAGE)}
              />
            ) : null}
            <RowAction
              kind="delete"
              label={t("remove.action")}
              onClick={() => team.remove(member)}
              disabled={disabled}
              {...lock(PERMISSIONS.TEAM_MANAGE)}
            />
          </RowActions>
        )}
      </td>
    </tr>
  );
}
