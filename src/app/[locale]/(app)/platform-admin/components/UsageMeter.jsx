import { useLocale } from "next-intl";

import styles from "../admin.module.css";

/*
 * Um limite de uma organização: nome, "3 / 20" e uma barra. Laranja a partir
 * de 80%, vermelho no limite. Sem limite, só o número. `own` marca um limite
 * próprio do cliente (#331).
 */
export default function UsageMeter({ label, used, limit, own = false, ownLabel }) {
  const locale = useLocale();
  const format = (value) => Number(value).toLocaleString(locale);
  const limited = limit != null;
  const share = limited ? Math.min(used / limit, 1) : 0;
  const tone = share >= 1 ? styles.meterFull : share >= 0.8 ? styles.meterHigh : "";

  return (
    <div className={`${styles.meter} ${tone}`}>
      <dt>{label}</dt>
      <dd>
        <span title={own ? ownLabel : undefined} className={own ? styles.meterOwn : undefined}>
          {limited ? `${format(used)} / ${format(limit)}` : format(used)}
        </span>
        <span className={styles.meterTrack} aria-hidden="true">
          <span style={{ width: `${share * 100}%` }} />
        </span>
      </dd>
    </div>
  );
}
