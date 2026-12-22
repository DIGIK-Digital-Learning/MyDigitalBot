"use client";

import { useTranslations } from "next-intl";

import { MEDALS } from "../lib/analytics.constants";
import { safeNumber } from "../lib/analytics.metrics";
import styles from "../analytics.module.css";

/**
 * Tabela de ranking de links.
 */
export default function LinksTable({ rows, maxClicks, offset = 0, format }) {
  const t = useTranslations("Analytics");
  const max = Math.max(1, safeNumber(maxClicks), ...rows.map((row) => safeNumber(row.clicks)));

  return (
    <table className={styles.rankingTable}>
      <thead>
        <tr>
          <th className={styles.rankingIndex}>#</th>
          <th>{t("rankings.columns.link")}</th>
          <th className={styles.rankingNumber}>{t("rankings.columns.clicks")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const position = offset + index;
          const medal = MEDALS[position];
          return (
            <tr key={row.id || `${offset}-${index}`} data-medal={medal}>
              <td className={styles.rankingIndex}>
                <span className={styles.rankingRank} data-medal={medal}>
                  {position + 1}
                </span>
              </td>
              <td>
                <span className={styles.rankingLabel} title={row.destinationUrl || row.label}>
                  {row.label}
                </span>
                <span className={styles.rankingBar} aria-hidden="true">
                  <span style={{ width: `${(safeNumber(row.clicks) / max) * 100}%` }} />
                </span>
              </td>
              <td className={styles.rankingNumber}>{format(row.clicks)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
