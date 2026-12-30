import { draftPaidFrom, formatMonth, freeFromOptions, paidFromOptions } from "../lib/services.helpers";
import styles from "../services.module.css";

/*
 * Marca «Plano gratuito»: desde quando e, se já mudou, o primeiro mês pago.
 * Os meses gratuitos não ficam por registar.
 */
export default function FreePlanFields({ page }) {
  const { t, locale, latestMonth, form, busy, setField } = page;
  const { draft } = form;
  const paidFrom = draftPaidFrom(draft);

  return (
    <div className={`${styles.freePlan} ${styles.wide}`}>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={draft.isFree}
          disabled={busy}
          onChange={(event) => setField("isFree", event.target.checked)}
        />
        <span>{t("freePlan")}</span>
      </label>

      {draft.isFree ? (
        <>
          <div className={styles.fields}>
            <label className={styles.field}>
              <span>{t("freeFrom")}</span>
              <select
                value={draft.freeFrom}
                disabled={busy}
                onChange={(event) => setField("freeFrom", event.target.value)}
              >
                {freeFromOptions(latestMonth, draft.freeFrom).map((month) => (
                  <option key={month} value={month}>
                    {formatMonth(month, locale)}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>{t("paidFrom")}</span>
              <select
                value={paidFrom}
                disabled={busy}
                onChange={(event) => setField("paidFrom", event.target.value)}
              >
                <option value="">{t("stillFree")}</option>
                {paidFromOptions(latestMonth, { ...draft, paidFrom }).map((month) => (
                  <option key={month} value={month}>
                    {formatMonth(month, locale)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>{t("freeHint")}</small>
        </>
      ) : null}
    </div>
  );
}
