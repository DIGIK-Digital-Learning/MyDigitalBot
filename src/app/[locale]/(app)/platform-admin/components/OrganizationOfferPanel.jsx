import { useLocale } from "next-intl";

import { parseAmountToCents } from "@/lib/billing/amount";

import { OWN_LIMITS } from "../lib/platformAdmin.constants";
import {
  dayMonthYear,
  euros,
  lisbonDate,
  offerLimits,
  offerPlans,
} from "../lib/platformAdmin.helpers";
import styles from "../admin.module.css";
import OfferCost from "./OfferCost";

/*
 * Proposta à medida (#332): nome, plano de partida, limites e preço com IVA,
 * com o custo estimado ao lado. Em rascunho edita-se; depois de enviada só se
 * renova ou cancela, para o cliente não ver a proposta mudar.
 */
export default function OrganizationOfferPanel({ translation, org, plans, busy, offers }) {
  const locale = useLocale();
  const { values } = offers.draft;
  const status = org.offer?.status;
  const accepted = status === "accepted";
  const sent = accepted || status === "sent" || status === "expired";
  const plan = plans.find((item) => item.id === Number(values.planId));
  const limits = offerLimits(values, plan);
  const grossCents = parseAmountToCents(values.amount);
  const titleId = `offer-${org.id}`;
  const t = (key, vars) => translation(`Admin.offer.${key}`, vars);
  const unlimited = translation("Admin.plans.unlimited");

  const action = (name, label = name) => (
    <button
      type="button"
      className={styles.linkButton}
      disabled={busy}
      onClick={() => offers.act(org, name)}
    >
      {t(label)}
    </button>
  );

  return (
    <form
      className={styles.limitsPanel}
      aria-labelledby={titleId}
      onSubmit={(e) => {
        e.preventDefault();
        offers.save(org);
      }}
    >
      <div>
        <h3 id={titleId} className={styles.limitsTitle}>
          {t("title", { org: org.name })}
        </h3>
        <p className={styles.limitsHint}>
          {sent
            ? t(`${status}Hint`, {
                date: dayMonthYear(
                  lisbonDate(accepted ? org.offer.acceptedAt : org.offer.expiresAt),
                ),
              })
            : t("hint")}
        </p>
      </div>

      {sent ? (
        <dl className={styles.offerSummary}>
          <div>
            <dt>{t("name")}</dt>
            <dd>{values.name}</dd>
          </div>
          <div>
            <dt>{t("price")}</dt>
            <dd>{euros(org.offer.amountCents, locale)}</dd>
          </div>
          {OWN_LIMITS.map(([name]) => (
            <div key={name}>
              <dt>{translation(`Admin.limits.${name}`)}</dt>
              <dd>{limits[name] ?? unlimited}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <>
          <div className={styles.limitsGrid}>
            <label className={styles.limitCard}>
              <span className={styles.limitName}>{t("name")}</span>
              <input
                className={styles.input}
                maxLength={80}
                required
                disabled={busy}
                value={values.name}
                placeholder={t("namePlaceholder")}
                onChange={(e) => offers.setField("name", e.target.value)}
              />
            </label>
            <label className={styles.limitCard}>
              <span className={styles.limitName}>{t("basePlan")}</span>
              <select
                className={styles.select}
                disabled={busy}
                value={values.planId}
                onChange={(e) => offers.setField("planId", e.target.value)}
              >
                {offerPlans(plans).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.limitCard}>
              <span className={styles.limitName}>{t("price")}</span>
              <input
                className={styles.input}
                inputMode="decimal"
                maxLength={10}
                required
                disabled={busy}
                value={values.amount}
                placeholder="450,00"
                onChange={(e) => offers.setField("amount", e.target.value)}
              />
            </label>
          </div>

          <div className={styles.limitsGrid}>
            {OWN_LIMITS.map(([name]) => (
              <label
                key={name}
                className={`${styles.limitCard} ${values.limits[name] ? styles.limitCardOwn : ""}`}
              >
                <span className={styles.limitName}>{translation(`Admin.limits.${name}`)}</span>
                <span className={styles.limitFacts}>
                  {translation("Admin.ownLimits.inPlan", {
                    limit: plan?.limits[name] ?? unlimited,
                  })}
                </span>
                <input
                  className={styles.input}
                  inputMode="numeric"
                  maxLength={6}
                  disabled={busy}
                  value={values.limits[name]}
                  placeholder={translation("Admin.ownLimits.samePlaceholder")}
                  onChange={(e) => offers.setLimit(name, e.target.value)}
                />
              </label>
            ))}
          </div>
        </>
      )}

      <OfferCost
        translation={translation}
        locale={locale}
        limits={limits}
        grossCents={sent ? org.offer.amountCents : grossCents}
      />

      <div className={styles.limitsActions}>
        {sent && !accepted ? action("renew", offers.emails ? "renewEmail" : "renew") : null}
        {sent ? null : (
          <button
            type="submit"
            className={styles.button}
            disabled={busy || !values.name.trim() || !grossCents}
          >
            {t("save")}
          </button>
        )}
        {status === "draft" ? action("send", offers.emails ? "sendEmail" : "send") : null}
        {sent || status === "draft" ? action("cancel") : null}
        <button type="button" className={styles.linkButton} disabled={busy} onClick={offers.close}>
          {t("close")}
        </button>
      </div>
    </form>
  );
}
