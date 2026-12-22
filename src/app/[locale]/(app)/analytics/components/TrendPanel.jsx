"use client";

import { Maximize2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { shortDay, summarize, toDate } from "../lib/analytics.metrics";
import styles from "../analytics.module.css";
import LineChart from "./LineChart";

/**
 * Painel compacto de uma série diária, com botão para expandir.
 */
export default function TrendPanel({ trend, locale, format, onExpand }) {
  const t = useTranslations("Analytics");
  const summary = summarize(trend.points);

  return (
    <div className={styles.trend}>
      <div className={styles.trendHeader}>
        <div className={styles.trendTitle}>
          <h3>{trend.title}</h3>
          <button
            type="button"
            className={styles.trendExpand}
            data-html2canvas-ignore="true"
            onClick={onExpand}
            aria-label={t("trends.expand")}
            title={t("trends.expand")}
          >
            <Maximize2 size={14} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.trendFigures}>
          <strong>{format(summary.total)}</strong>
          <span>
            {summary.total > 0
              ? t("trends.peak", {
                  count: format(summary.peakValue),
                  date: shortDay(toDate(trend.points[summary.peakIndex].date), locale),
                })
              : t("trends.empty")}
          </span>
        </div>
      </div>
      <LineChart points={trend.points} locale={locale} format={format} tone={trend.tone} />
    </div>
  );
}
