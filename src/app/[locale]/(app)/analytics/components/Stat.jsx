import { Link } from "@/i18n/navigation";

import styles from "../analytics.module.css";

/**
 * Célula de métrica: etiqueta, número grande, barra opcional e contexto.
 */
export default function Stat({ label, value, meta, percent, attention = false, href }) {
  const body = (
    <>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statBody}>
        <span className={styles.statValue}>{value}</span>
        {typeof percent === "number" ? (
          <span className={styles.statBar} aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </span>
        ) : null}
        {meta ? (
          <span
            className={`${styles.statMeta} ${attention ? styles.statAttention : ""}`}
          >
            {meta}
          </span>
        ) : null}
      </span>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={styles.stat}>
        {body}
      </Link>
    );
  }

  return <div className={styles.stat}>{body}</div>;
}
