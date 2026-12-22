import { safeNumber, safePercent } from "../lib/analytics.metrics";
import styles from "../analytics.module.css";

/**
 * Lista de barras horizontais para distribuições por categoria.
 */
export default function Breakdown({ title, items, format, emptyMessage }) {
  const total = items.reduce((sum, item) => sum + safeNumber(item.value), 0);
  const max = Math.max(1, ...items.map((item) => safeNumber(item.value)));

  return (
    <div className={styles.breakdown}>
      <div className={styles.breakdownHeader}>
        <h3>{title}</h3>
        <strong>{format(total)}</strong>
      </div>
      {total > 0 ? (
        <ul className={styles.breakdownList}>
          {items.map((item) => {
            const value = safeNumber(item.value);
            return (
              <li key={item.key} className={styles.breakdownRow}>
                <span className={styles.breakdownMeta}>
                  <span className={styles.breakdownLabel}>{item.label}</span>
                  <span className={styles.breakdownValue}>
                    {format(value)}
                    <small>{safePercent(value, total)}%</small>
                  </span>
                </span>
                <span className={styles.breakdownTrack} aria-hidden="true">
                  <span
                    className={styles.breakdownFill}
                    data-tone={item.tone || "brand"}
                    style={{ width: `${(value / max) * 100}%` }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.emptyState}>{emptyMessage}</p>
      )}
    </div>
  );
}
