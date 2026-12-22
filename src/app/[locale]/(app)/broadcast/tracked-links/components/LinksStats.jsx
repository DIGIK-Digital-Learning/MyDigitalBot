import styles from "../tracked-links.module.css";

/* Links criados (contam para o plano) e links diferentes já enviados. */
export default function LinksStats({
  createdCount,
  createdLimit,
  createdFull,
  sentCount,
  translation,
}) {
  return (
    <div className={styles.header}>
      <div className={styles.stats}>
        {/* Os que contam para o plano (os eliminados não contam). */}
        <div
          className={styles.statCard}
          title={translation("Plans.usage.trackedLinksHint")}
        >
          <div className={styles.statLabel}>
            {translation("TrackedLinks.createdCard")}
          </div>
          <div
            className={`${styles.statValue} ${
              createdFull ? styles.statFull : ""
            }`}
          >
            {createdCount}
            {createdLimit != null ? (
              <span className={styles.statLimit}> / {createdLimit}</span>
            ) : null}
          </div>
        </div>

        {/* Quantos links diferentes já foram enviados. */}
        <div className={styles.statCard}>
          <div className={styles.statLabel}>
            {translation("TrackedLinks.sentCard")}
          </div>
          <div className={styles.statValue}>{sentCount}</div>
        </div>
      </div>
    </div>
  );
}
