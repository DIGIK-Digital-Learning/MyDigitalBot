import styles from "../../broadcast.module.css";

/**
 * Colaboradores | Grupos Teams (#166). Quando a mensagem não pode ir para
 * grupos, o separador fica desativado e diz porquê.
 */
export default function AudienceTabs({
  audience,
  canUseGroups,
  blockedReason = null,
  onChooseUsers,
  onChooseGroups,
  translation,
}) {
  return (
    <div>
      <div className={styles.audienceTabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={audience === "users"}
          className={`${styles.channelBtn} ${styles.audienceTab} ${
            audience === "users" ? styles.channelBtnActive : ""
          }`}
          onClick={onChooseUsers}
        >
          {translation("Broadcast.groups.tabUsers")}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={audience === "groups"}
          className={`${styles.channelBtn} ${styles.audienceTab} ${
            audience === "groups" ? styles.channelBtnActive : ""
          }`}
          onClick={onChooseGroups}
          disabled={!canUseGroups}
        >
          {translation("Broadcast.groups.tabGroups")}
        </button>
      </div>

      {blockedReason ? (
        <p className={styles.audienceHint}>{blockedReason}</p>
      ) : null}
    </div>
  );
}
