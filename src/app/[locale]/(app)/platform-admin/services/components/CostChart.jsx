import { formatAxis, formatMoney, formatMonth, shortMonth } from "../lib/services.helpers";
import styles from "../services.module.css";

const SOURCES = ["invoice", "estimate"];

/* Um mês: a coluna, a leitura ao passar o rato e o clique para o abrir. */
function MonthColumn({ page, bar, first }) {
  const { t, locale, month, busy, summary } = page;
  const { axisMax } = summary;
  const name = formatMonth(bar.month, locale);
  const lines = bar.hasData
    ? [
        formatMoney(bar.totalCents, locale),
        ...SOURCES.map((s) => `${t(`summary.${s}`)}: ${formatMoney(bar[`${s}Cents`], locale)}`),
      ]
    : [t("chart.noData")];
  if (bar.hasData && bar.missing) lines.push(t("missing", { count: bar.missing }));
  const year = first || bar.month.endsWith("-01") ? bar.month.slice(0, 4) : null;

  return (
    <li>
      <button
        type="button"
        className={styles.column}
        aria-pressed={bar.month === month}
        aria-label={`${name}: ${lines.join("; ")}`}
        disabled={busy}
        onClick={() => page.changeMonth(bar.month)}
      >
        <span className={styles.plot} aria-hidden>
          {SOURCES.filter((source) => bar[`${source}Cents`] > 0).map((source) => (
            <span
              key={source}
              className={styles.segment}
              data-source={source}
              style={{ height: `${(bar[`${source}Cents`] / axisMax) * 100}%` }}
            />
          ))}
        </span>
        <span className={styles.columnLabel} aria-hidden>
          {shortMonth(bar.month, locale)}
          <small>{year}</small>
        </span>
        <span className={styles.tooltip} aria-hidden>
          <span>{name}</span>
          {lines.map((line, index) =>
            index === 0 ? <strong key={line}>{line}</strong> : <span key={line}>{line}</span>,
          )}
        </span>
      </button>
    </li>
  );
}

/* Os mesmos números em tabela, para ler sem rato ou copiar. */
function ChartTable({ page }) {
  const { t, locale, summary } = page;
  return (
    <details className={styles.chartTable}>
      <summary>{t("chart.table")}</summary>
      <div className={styles.tableScroll}>
        <table>
          <thead>
            <tr>
              <th scope="col">{t("month")}</th>
              {SOURCES.map((source) => (
                <th key={source} scope="col">
                  {t(`summary.${source}`)}
                </th>
              ))}
              <th scope="col">{t("chart.total")}</th>
              <th scope="col">{t("chart.missing")}</th>
            </tr>
          </thead>
          <tbody>
            {summary.bars.toReversed().map((bar) => (
              <tr key={bar.month}>
                <th scope="row">{formatMonth(bar.month, locale)}</th>
                {[...SOURCES, "total"].map((key) => (
                  <td key={key}>{bar.hasData ? formatMoney(bar[`${key}Cents`], locale) : "—"}</td>
                ))}
                <td>{bar.missing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Evolução de 12 meses (#363): faturas e estimativas empilhadas. */
export default function CostChart({ page }) {
  const { t, locale, summary } = page;
  const { bars, axisMax } = summary;

  return (
    <div className={styles.chart}>
      <div className={styles.chartHeading}>
        <h2>{t("chart.title")}</h2>
        <ul className={styles.legend}>
          {SOURCES.map((source) => (
            <li key={source}>
              <span className={styles.key} data-source={source} aria-hidden />
              {t(`summary.${source}`)}
            </li>
          ))}
        </ul>
      </div>

      {bars.some((bar) => bar.hasData) ? (
        <>
          <div className={styles.chartBody}>
            <div className={styles.axis} aria-hidden>
              {[axisMax, axisMax / 2, 0].map((tick) => (
                <span key={tick}>{formatAxis(tick, locale)}</span>
              ))}
            </div>
            <ol className={styles.columns} aria-label={t("chart.title")}>
              {bars.map((bar, index) => (
                <MonthColumn key={bar.month} page={page} bar={bar} first={index === 0} />
              ))}
            </ol>
          </div>
          <ChartTable page={page} />
        </>
      ) : (
        <p className={styles.empty}>{t("chart.empty")}</p>
      )}
    </div>
  );
}
