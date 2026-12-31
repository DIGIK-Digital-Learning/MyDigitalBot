import { AlertTriangle } from "lucide-react";
import { useLocale } from "next-intl";

import { formatMegabytes } from "@/lib/uploads/mediaSpace";

import styles from "../media.module.css";

/*
 * Espaço dos ficheiros: usado, total, percentagem e barra. A partir de 80% e
 * de 95%, e quando está cheio, explica o que fazer.
 */
export default function SpaceMeter({ space, translation }) {
  const locale = useLocale();
  const values = {
    used: formatMegabytes(space.used, locale),
    limit: formatMegabytes(space.limit, locale),
  };

  return (
    <div className={`${styles.statCard} ${styles.space} ${styles[space.level] || ""}`}>
      <div className={styles.statLabel}>{translation("Media.totalSize")}</div>
      <div className={styles.spaceNumbers}>
        <span>{translation("Media.space.usedOf", values)}</span>
        <strong>{space.percent}%</strong>
      </div>
      <div
        className={styles.spaceTrack}
        role="meter"
        aria-label={translation("Media.totalSize")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={space.percent}
        aria-valuetext={translation("Media.space.usedOf", values)}
      >
        <span style={{ width: `${space.share * 100}%` }} />
      </div>
    </div>
  );
}

export function SpaceNotice({ space, canDelete, translation }) {
  if (space.level === "ok") return null;

  return (
    <div
      className={`${styles.spaceNotice} ${styles[space.level]}`}
      role={space.level === "high" ? "status" : "alert"}
    >
      <AlertTriangle size={18} aria-hidden="true" />
      <p>
        <strong>{translation(`Media.space.${space.level}`, { percent: space.percent })}</strong>{" "}
        {translation(canDelete ? "Media.space.freeHere" : "Media.space.askManager")}
      </p>
    </div>
  );
}
