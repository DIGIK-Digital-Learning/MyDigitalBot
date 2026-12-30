import { isFreeMonth } from "@/lib/platform/serviceCosts";

import useCostHistory from "../hooks/useCostHistory";
import { formatDateTime, formatMoney } from "../lib/services.helpers";
import styles from "../services.module.css";

/* Quem mudou o valor deste mês, quando, e o que lá estava antes. */
export default function CostHistory({ page, service }) {
  const { t, locale, month } = page;
  const history = useCostHistory(service.id, month);

  const value = (cost) =>
    cost
      ? `${formatMoney(cost.amountCents, locale)} (${t(`sources.${cost.source}`)})`
      : t(isFreeMonth(service, month) ? "free" : "notRecorded");

  return (
    <div className={styles.history}>
      <h4>{t("history")}</h4>
      {history.status === "loading" ? <p>{t("loading")}</p> : null}
      {history.status === "failed" ? (
        <p role="alert">
          {t("historyFailed")}{" "}
          <button type="button" className={styles.textButton} onClick={history.retry}>
            {t("retry")}
          </button>
        </p>
      ) : null}
      {history.status === "ready" && !history.items.length ? <p>{t("historyEmpty")}</p> : null}
      {history.items.length ? (
        <ol>
          {history.items.map((item) => (
            <li key={item.id}>
              <span>
                {value(item.before)} → <strong>{value(item.after)}</strong>
              </span>
              <small>
                {t("changedBy", {
                  date: formatDateTime(item.changedAt, locale),
                  user: item.changedBy ?? t("unknownUser"),
                })}
              </small>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
