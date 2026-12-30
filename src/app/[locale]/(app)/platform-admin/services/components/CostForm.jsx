import { COST_SOURCES } from "@/lib/platform/serviceCosts";

import { currencyOptions, formatMonth } from "../lib/services.helpers";
import styles from "../services.module.css";
import CostHistory from "./CostHistory";

/* Registar ou corrigir o valor de um serviço no mês escolhido. */
export default function CostForm({ page, service, cost }) {
  const { t, locale, month, form, busy, setField } = page;
  const { draft, error } = form;

  return (
    <div className={styles.panel}>
      <form
        className={styles.form}
        aria-label={t("costFormTitle", { service: service.name, month: formatMonth(month, locale) })}
        onSubmit={(event) => {
          event.preventDefault();
          page.submitCost();
        }}
      >
        <h3>{t("costFormTitle", { service: service.name, month: formatMonth(month, locale) })}</h3>

        <div className={styles.fields}>
          <label className={styles.field}>
            <span>{t("amount")}</span>
            <input
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              placeholder={t("amountPlaceholder")}
              value={draft.amount}
              disabled={busy}
              onChange={(event) => setField("amount", event.target.value)}
            />
          </label>

          <fieldset className={styles.sources} disabled={busy}>
            <legend>{t("source")}</legend>
            {COST_SOURCES.map((source) => (
              <label key={source}>
                <input
                  type="radio"
                  name="cost-source"
                  value={source}
                  checked={draft.source === source}
                  onChange={() => setField("source", source)}
                />
                <span>{t(`sources.${source}`)}</span>
              </label>
            ))}
          </fieldset>

          <div className={styles.original}>
            <label className={styles.field}>
              <span>{t("originalAmount")}</span>
              <input
                inputMode="decimal"
                autoComplete="off"
                value={draft.originalAmount}
                disabled={busy}
                onChange={(event) => setField("originalAmount", event.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span>{t("currency")}</span>
              <select
                value={draft.originalCurrency}
                disabled={busy}
                onChange={(event) => setField("originalCurrency", event.target.value)}
              >
                {currencyOptions(cost?.originalCurrency).map((currency) => (
                  <option key={currency}>{currency}</option>
                ))}
              </select>
            </label>
          </div>

          <label className={`${styles.field} ${styles.wide}`}>
            <span>{t("note")}</span>
            <input
              maxLength={300}
              value={draft.note}
              disabled={busy}
              onChange={(event) => setField("note", event.target.value)}
            />
          </label>
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        <div className={styles.formActions}>
          <button type="submit" className={styles.primary} disabled={busy || !draft.amount.trim()}>
            {t(busy ? "saving" : "save")}
          </button>
          <button
            type="button"
            className={styles.secondary}
            disabled={busy}
            onClick={() => page.toggleForm("cost", service)}
          >
            {t("cancel")}
          </button>
          {cost ? (
            <button
              type="button"
              className={styles.dangerButton}
              disabled={busy}
              onClick={() => page.removeCost(service)}
            >
              {t("clear")}
            </button>
          ) : null}
        </div>
      </form>

      <CostHistory page={page} service={service} />
    </div>
  );
}
