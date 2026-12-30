import { formatMoney, formatMonth, formatPercent } from "../lib/services.helpers";
import styles from "../services.module.css";

/* Diferença para o mês anterior, em euros e em percentagem. */
function Comparison({ page }) {
  const { t, locale, summary } = page;
  const { comparison, previousMonth } = summary;
  const month = formatMonth(previousMonth, locale);
  if (!comparison) return <p>{t("summary.noComparison", { month })}</p>;

  const { diffCents, ratio, partial } = comparison;
  const direction = diffCents === 0 ? "same" : diffCents > 0 ? "more" : "less";
  return (
    <>
      <p>
        {t.rich(`summary.${direction}`, {
          month,
          amount: formatMoney(Math.abs(diffCents), locale),
          percent: ratio === null ? "" : ` (${formatPercent(ratio, locale, true)})`,
          b: (text) => <strong>{text}</strong>,
        })}
      </p>
      {partial ? <small>{t("summary.partial")}</small> : null}
    </>
  );
}

/* O peso de cada serviço no total; os que custam 0 € não aparecem. */
function Shares({ page }) {
  const { t, locale, summary } = page;
  return (
    <div className={styles.shares}>
      <h3>{t("summary.shares")}</h3>
      {summary.shares.length ? (
        <ul>
          {summary.shares.map((share) => (
            <li key={share.id}>
              <span>{share.name}</span>
              <span className={styles.shareValue}>
                {formatMoney(share.amountCents, locale)} · {formatPercent(share.ratio, locale)}
              </span>
              <span className={styles.shareTrack} aria-hidden>
                <span style={{ width: `${share.ratio * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("summary.noShares")}</p>
      )}
    </div>
  );
}

/** O mês escolhido (#363): total, comparação e peso de cada serviço. */
export default function MonthSummary({ page }) {
  const { t, locale, month, summary } = page;
  const { current } = summary;
  const provisional = current.hasData && current.missing > 0;

  return (
    <div className={styles.summary}>
      <div className={styles.total}>
        <h2>
          {t(provisional ? "summary.provisionalTotal" : "summary.total", {
            month: formatMonth(month, locale),
          })}
        </h2>
        {current.hasData ? (
          <>
            <strong className={styles.totalValue}>{formatMoney(current.totalCents, locale)}</strong>
            <dl className={styles.split}>
              {["invoice", "estimate"].map((source) => (
                <div key={source}>
                  <dt>
                    <span className={styles.key} data-source={source} aria-hidden />
                    {t(`summary.${source}`)}
                  </dt>
                  <dd>{formatMoney(current[`${source}Cents`], locale)}</dd>
                </div>
              ))}
            </dl>
            <Comparison page={page} />
          </>
        ) : (
          <p>{t("summary.noData")}</p>
        )}
      </div>
      <Shares page={page} />
    </div>
  );
}
