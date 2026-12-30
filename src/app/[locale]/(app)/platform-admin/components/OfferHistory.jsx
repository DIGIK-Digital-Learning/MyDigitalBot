import { useLocale } from "next-intl";

import useOfferHistory from "../hooks/useOfferHistory";
import { OWN_LIMITS } from "../lib/platformAdmin.constants";
import { dayMonthYear, euros, lisbonDate } from "../lib/platformAdmin.helpers";
import styles from "../admin.module.css";

const DATES = ["createdAt", "sentAt", "expiresAt", "acceptedAt", "paidAt", "canceledAt"];

/* Uma cancelada que o cliente já tinha aceitado não é igual às outras. */
function statusKey(offer) {
  return offer.status === "canceled" && offer.acceptedAt ? "acceptedCanceled" : offer.status;
}

/*
 * Todas as propostas feitas a uma organização (#358), só para consulta. Dos
 * limites mostra os combinados: os outros são os do plano de partida, que
 * pode ter mudado desde então.
 */
export default function OfferHistory({ translation, org, plans }) {
  const locale = useLocale();
  const { status, items, retry } = useOfferHistory(org.id, org.offer);
  const titleId = `offer-history-${org.id}`;
  const t = (key, vars) => translation(`Admin.offer.history.${key}`, vars);

  return (
    <section className={styles.limitsPanel} aria-labelledby={titleId}>
      <div>
        <h3 id={titleId} className={styles.limitsTitle}>
          {t("title")}
        </h3>
        {items.length ? <p className={styles.limitsHint}>{t("hint")}</p> : null}
      </div>

      {status === "loading" ? <p className={styles.limitsHint}>{t("loading")}</p> : null}
      {status === "error" ? (
        <p className={styles.limitsHint} role="alert">
          {t("error")}{" "}
          <button type="button" className={styles.linkButton} onClick={retry}>
            {t("retry")}
          </button>
        </p>
      ) : null}
      {status === "ready" && !items.length ? (
        <p className={styles.limitsHint}>{t("empty")}</p>
      ) : null}

      {items.length ? (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.historyTable}`}>
            <thead>
              <tr>
                {["offer", "price", "limits", "status", "dates"].map((key) => (
                  <th key={key} scope="col">
                    {t(`columns.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((offer) => {
                const agreed = OWN_LIMITS.filter(([name]) => offer.limits[name] != null);
                const plan = plans.find((item) => item.id === offer.planId);
                return (
                  <tr key={offer.id}>
                    <th scope="row">
                      {offer.name}
                      {plan ? (
                        <span className={styles.muted}>{t("fromPlan", { plan: plan.name })}</span>
                      ) : null}
                    </th>
                    <td>{euros(offer.amountCents, locale)}</td>
                    <td>
                      {agreed.length ? (
                        <ul className={styles.historyList}>
                          {agreed.map(([name]) => (
                            <li key={name}>
                              {translation(`Admin.limits.${name}`)}: {offer.limits[name]}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        t("samePlan")
                      )}
                    </td>
                    <td>{t(`status.${statusKey(offer)}`)}</td>
                    <td>
                      <ul className={styles.historyList}>
                        {DATES.filter((name) => offer[name]).map((name) => (
                          <li key={name}>
                            {t(`dates.${name}`, { date: dayMonthYear(lisbonDate(offer[name])) })}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
