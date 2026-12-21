import { UserPlus } from "lucide-react";

import { PERMISSIONS } from "@/lib/auth/permissions";

import settingsStyles from "../../settings.module.css";
import styles from "../team.module.css";

/* Convidar alguém para a equipa: email e tipo de utilizador. */
export default function TeamInviteForm({ team }) {
  const { t, invite, canManage, lock, assignableTypes, typeLabel } = team;
  const disabled = invite.inviting || !canManage;

  return (
    <>
      <form className={styles.inviteRow} onSubmit={invite.submit}>
        <label className={settingsStyles.field}>
          <span>{t("invite.email")}</span>
          <input
            type="email"
            value={invite.email}
            onChange={(event) => invite.setEmail(event.target.value)}
            placeholder={t("invite.emailPlaceholder")}
            maxLength={254}
            required
            disabled={disabled}
            {...lock(PERMISSIONS.TEAM_MANAGE)}
          />
        </label>
        <label className={settingsStyles.field}>
          <span>{t("invite.type")}</span>
          <select
            value={invite.typeId ?? ""}
            onChange={(event) => invite.setTypeId(Number(event.target.value))}
            disabled={disabled}
            {...lock(PERMISSIONS.TEAM_MANAGE)}
          >
            {assignableTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {typeLabel(type)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className={settingsStyles.primaryButton}
          disabled={disabled || invite.blocked}
          title={invite.fullHint}
          {...lock(PERMISSIONS.TEAM_MANAGE)}
        >
          <UserPlus size={16} aria-hidden />
          <span>{invite.inviting ? t("invite.sending") : t("invite.button")}</span>
        </button>
      </form>
      <p className={settingsStyles.helpText}>{t("invite.help")}</p>
    </>
  );
}
