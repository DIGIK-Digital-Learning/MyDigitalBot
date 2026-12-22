import { useLocale } from "next-intl";
import styles from "../detail/detail.module.css";
import { formatDateTime } from "../lib/trackedLinks.helpers";

/* O link, o destino e os números do envio. */
export default function LinkDetailSummary({ summary, translation }) {
  const locale = useLocale();
  return (
    <div className={styles.headerCard}>
      <div className={styles.headerInfo}>
        <h1 className={styles.title}>
          {summary.linkLabel || translation("untitled")}
        </h1>

        <div className={styles.metaRow}>
          <span className={styles.metaPill}>
            {summary.channel || "-"}
          </span>
          <span className={styles.metaPill}>
            {translation("key")}: <code>{summary.linkKey || "-"}</code>
          </span>
        </div>

        <div className={styles.destinationBox}>
          <div className={styles.destinationLabel}>
            {translation("destinationUrl")}
          </div>
          <div className={styles.destinationValue}>
            {summary.destinationUrl || "-"}
          </div>
        </div>
      </div>

      <div className={styles.cardsGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            {translation("recipient")}
          </div>
          <div className={styles.kpiValue}>{summary.totalRecipients}</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>{translation("clicked")}</div>
          <div className={styles.kpiValue}>{summary.clickedCount}</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            {translation("notClicked")}
          </div>
          <div className={styles.kpiValue}>{summary.notClickedCount}</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            {translation("totalClicks")}
          </div>
          <div className={styles.kpiValue}>{summary.totalClicks}</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>
            {translation("clickRate")}
          </div>
          <div className={styles.kpiValue}>{summary.clickRate}%</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>{translation("created")}</div>
          <div className={styles.kpiValue}>
            {formatDateTime(summary.createdAt, locale)}
          </div>
        </div>
      </div>
    </div>
  );
}
