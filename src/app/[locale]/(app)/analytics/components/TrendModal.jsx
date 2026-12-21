"use client";

import { useTranslations } from "next-intl";

import {
  fullDay,
  safePercent,
  summarize,
  toDate,
  topDays as pickTopDays,
  weekDeltaPercent,
} from "../lib/analytics.metrics";
import styles from "../analytics.module.css";
import LineChart from "./LineChart";

/**
 * Modal com a análise detalhada de uma série diária.
 */
export default function TrendModal({ trend, locale, format, decimalFormat, onClose }) {
  const t = useTranslations("Analytics");
  const summary = summarize(trend.points);
  const topDays = pickTopDays(trend.points);

  const percent = weekDeltaPercent(summary);
  const weekDelta =
    percent === null
      ? t("trends.detail.lastWeekNoBase")
      : t("trends.detail.lastWeekMeta", {
          delta: `${percent > 0 ? "+" : ""}${percent}%`,
        });

  return (
    <div className={styles.modalBackdrop} onClick={onClose}>
      <section
        className={`${styles.modal} ${styles.modalFull}`}
        role="dialog"
        aria-modal="true"
        aria-label={trend.title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.sectionHeader}>
          <div className={styles.sectionCopy}>
            <h2>{trend.title}</h2>
            <p>{trend.description}</p>
          </div>
          <button type="button" className={styles.sectionToggle} onClick={onClose}>
            {t("trends.close")}
          </button>
        </header>
        <div className={styles.detailBody}>
          <div className={styles.detailStats}>
            <div className={styles.detailStat}>
              <span>{t("trends.detail.total")}</span>
              <strong>{format(summary.total)}</strong>
              <small>
                {t("trends.detail.totalMeta", {
                  active: format(summary.activeDays),
                  days: format(summary.days),
                })}
              </small>
            </div>
            <div className={styles.detailStat}>
              <span>{t("trends.detail.average")}</span>
              <strong>{decimalFormat(summary.average)}</strong>
              <small>
                {t("trends.detail.averageMeta", { value: decimalFormat(summary.activeAverage) })}
              </small>
            </div>
            <div className={styles.detailStat}>
              <span>{t("trends.detail.peak")}</span>
              <strong>{format(summary.peakValue)}</strong>
              <small>
                {summary.peakValue > 0
                  ? t("trends.detail.peakMeta", {
                      date: fullDay(toDate(trend.points[summary.peakIndex].date), locale),
                    })
                  : t("trends.empty")}
              </small>
            </div>
            <div className={styles.detailStat}>
              <span>{t("trends.detail.lastWeek")}</span>
              <strong>{format(summary.lastWeek)}</strong>
              <small>{weekDelta}</small>
            </div>
          </div>

          <div className={styles.detailLayout}>
            <div className={styles.detailChart}>
              <LineChart
                points={trend.points}
                locale={locale}
                format={format}
                tone={trend.tone}
                detailed
                fill
              />
            </div>

            <aside className={styles.detailAside}>
              <h3>{t("trends.detail.topDays")}</h3>
              {topDays.length ? (
                <table className={styles.rankingTable}>
                  <thead>
                    <tr>
                      <th className={styles.rankingIndex}>#</th>
                      <th>{t("trends.detail.columns.day")}</th>
                      <th className={styles.rankingNumber}>{t("trends.detail.columns.value")}</th>
                      <th className={styles.rankingNumber}>{t("trends.detail.columns.share")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topDays.map((point, index) => (
                      <tr key={point.date}>
                        <td className={styles.rankingIndex}>
                          <span className={styles.rankingRank}>{index + 1}</span>
                        </td>
                        <td>
                          <span className={styles.rankingLabel}>
                            {fullDay(toDate(point.date), locale)}
                          </span>
                        </td>
                        <td className={styles.rankingNumber}>{format(point.value)}</td>
                        <td className={styles.rankingNumber}>
                          {safePercent(point.value, summary.total)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className={styles.emptyState}>{t("trends.empty")}</p>
              )}
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}
