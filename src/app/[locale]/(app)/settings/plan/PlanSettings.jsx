"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check, Lock } from "lucide-react";

import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import usePermissions from "@/app/PermissionsContext";
import { Link } from "@/i18n/navigation";
import { fetchBilling, startCheckout } from "@/lib/billing/billing.api";
import { COUNTRY_CODES, isEuCountry, postalCodeRequired } from "@/lib/billing/countries";
import { chargeFor, netFromGross, taxTreatmentForCountry } from "@/lib/billing/vat";

import settingsStyles from "../settings.module.css";
import styles from "./plan.module.css";


const LIMIT_KEYS = [
  "users",
  "teamMembers",
  "assistants",
  "automations",
  "dailyMessagesPerChannel",
  "customUserTypes",
];

const EMPTY_BILLING = {
  company_name: "",
  vat_number: "",
  address: "",
  postal_code: "",
  city: "",
  region: "",
  country: "PT",
};

/*
 * Definições → Plano e pagamento (loja online). O dono ou um Administrador
 * escolhe o plano, preenche a faturação e carrega em «Ativar plano»; o
 * pagamento é do fornecedor (hoje o simulado; depois o Stripe).
 * Sem preços: o valor a cobrar vem do fornecedor de pagamento.
 */
export default function PlanSettings() {
  const t = useTranslations("Billing");
  const settingsT = useTranslations("Settings");
  const permissionsT = useTranslations("Permissions");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { org } = useOrganization(user);
  const orgId = org?.id ?? null;
  const { isAdmin, ready } = usePermissions();

  const [overview, setOverview] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [planId, setPlanId] = useState(null);
  const [billing, setBilling] = useState(EMPTY_BILLING);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  /* Todos os países, pelo nome na língua da página; Portugal primeiro. */
  const countries = useMemo(() => {
    let names = null;
    try {
      names = new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      names = null;
    }
    const list = COUNTRY_CODES.map((code) => ({ code, name: names?.of(code) ?? code }));
    const collator = new Intl.Collator(locale);
    list.sort((a, b) =>
      a.code === "PT" ? -1 : b.code === "PT" ? 1 : collator.compare(a.name, b.name),
    );
    return list;
  }, [locale]);

  const load = useCallback(async () => {
    if (!orgId) return;
    try {
      const item = await fetchBilling(orgId);
      setOverview(item);
      if (item.billing) {
        setBilling({
          ...EMPTY_BILLING,
          ...Object.fromEntries(
            Object.keys(EMPTY_BILLING).map((key) => [key, item.billing[key] ?? ""]),
          ),
        });
      }
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [orgId]);

  useEffect(() => {
    if (ready && isAdmin) load();
  }, [load, ready, isAdmin]);

  if (!ready) return null;

  if (!isAdmin) {
    return (
      <main className={settingsStyles.page}>
        <div className={styles.notice} role="status">
          <Lock size={28} aria-hidden="true" />
          <h2>{permissionsT("noPage.title")}</h2>
          <p>{t("adminsOnly")}</p>
        </div>
      </main>
    );
  }

  const result = searchParams.get("result");
  const formatDate = (iso) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "pt-PT", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Lisbon",
    }).format(new Date(iso));

  const current = overview?.currentPlan ?? null;
  const pendingPurchase =
    overview?.latestPurchase?.status === "pending" ? overview.latestPurchase : null;

  function setField(field, value) {
    setBilling((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!planId || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setFieldErrors({});
    try {
      const { redirectUrl } = await startCheckout(orgId, { planId, billing, locale });
      window.location.assign(redirectUrl);
    } catch (error) {
      if (error.code === "INVALID_BILLING" && error.fields) {
        setFieldErrors(error.fields);
        setSubmitError(t("errors.INVALID_BILLING"));
      } else {
        setSubmitError(
          error.code && t.has(`errors.${error.code}`)
            ? t(`errors.${error.code}`)
            : t("errors.generic"),
        );
      }
      setSubmitting(false);
    }
  }

  const fieldError = (field) =>
    fieldErrors[field] ? t(`fieldErrors.${fieldErrors[field]}`) : null;

  const country = billing.country;
  const vatKind = country === "PT" ? "pt" : isEuCountry(country) ? "eu" : "other";

  const money = (cents) =>
    new Intl.NumberFormat(locale === "en" ? "en-GB" : "pt-PT", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
      useGrouping: "always",
    }).format(cents / 100);

  /* O total do plano escolhido para o país da faturação (com IVA só em Portugal). */
  const selectedPlan = (overview?.plans ?? []).find((plan) => plan.id === planId);
  const charge =
    selectedPlan?.priceCents != null
      ? chargeFor(selectedPlan.priceCents, taxTreatmentForCountry(country, isEuCountry))
      : null;

  const textField = (field, { optional = false, placeholder, label, help } = {}) => (
    <label className={settingsStyles.field}>
      <span>
        {label ?? t(`fields.${field}`)}
        {optional ? (
          <small className={settingsStyles.optionalLabel}>{t("optional")}</small>
        ) : null}
      </span>
      <input
        value={billing[field]}
        onChange={(event) => setField(field, event.target.value)}
        aria-invalid={fieldErrors[field] ? "true" : undefined}
        placeholder={placeholder}
        autoComplete="off"
      />
      {fieldError(field) ? (
        <small className={styles.fieldError}>{fieldError(field)}</small>
      ) : help ? (
        <small>{help}</small>
      ) : null}
    </label>
  );

  return (
    <main className={settingsStyles.page}>
      <header className={settingsStyles.header}>
        <h1 className={settingsStyles.pageTitle}>{settingsT("title")}</h1>
        <p className={settingsStyles.pageDescription}>{t("description")}</p>
      </header>

      {result === "success" ? (
        <div className={styles.success} role="status">
          {t("result.success")}
        </div>
      ) : null}
      {result === "canceled" || result === "failed" ? (
        <div className={styles.warning} role="status">
          {t("result.failed")}
        </div>
      ) : null}

      {loadError ? (
        <div className={settingsStyles.errorBox} role="alert">
          <span>{t("loadError")}</span>
          <button type="button" className={settingsStyles.secondaryButton} onClick={load}>
            {t("retry")}
          </button>
        </div>
      ) : null}

      <section className={settingsStyles.section} aria-labelledby="current-plan-title">
        <div className={settingsStyles.sectionHeading}>
          <h2 id="current-plan-title">{t("current.title")}</h2>
          {current ? (
            <p>
              <strong className={styles.currentName}>{current.name}</strong>
              {current.expiresAt
                ? ` · ${
                    current.expired
                      ? t("current.ended", { date: formatDate(current.expiresAt) })
                      : t("current.endsAt", { date: formatDate(current.expiresAt) })
                  }`
                : ""}
            </p>
          ) : (
            <p>{overview ? t("current.none") : "…"}</p>
          )}
          {pendingPurchase ? <p className={styles.pending}>{t("current.pending")}</p> : null}
        </div>
      </section>

      <form className={settingsStyles.form} onSubmit={submit}>
        <section className={settingsStyles.section} aria-labelledby="choose-plan-title">
          <div className={settingsStyles.sectionHeading}>
            <h2 id="choose-plan-title">{t("choose.title")}</h2>
            <p>{t("choose.description")}</p>
          </div>

          <div className={styles.plans} role="radiogroup" aria-labelledby="choose-plan-title">
            {(overview?.plans ?? []).map((plan) => {
              const selected = planId === plan.id;
              const isCurrent = current?.id === plan.id && !current?.expiresAt;
              return (
                <button
                  type="button"
                  key={plan.id}
                  role="radio"
                  aria-checked={selected}
                  disabled={isCurrent}
                  className={`${styles.planCard} ${selected ? styles.planSelected : ""}`}
                  onClick={() => setPlanId(plan.id)}
                >
                  <span className={styles.planName}>
                    {plan.name}
                    {isCurrent ? <em className={styles.badge}>{t("choose.current")}</em> : null}
                  </span>
                  {plan.priceCents != null ? (
                    <span className={styles.planPrice}>
                      <strong>{t("price.gross", { price: money(plan.priceCents) })}</strong>
                      <small>{t("price.net", { price: money(netFromGross(plan.priceCents)) })}</small>
                    </span>
                  ) : null}
                  <ul className={styles.limits}>
                    {LIMIT_KEYS.map((key) => (
                      <li key={key}>
                        <Check size={14} aria-hidden="true" />
                        {plan.limits[key] == null
                          ? t(`limitsUnlimited.${key}`)
                          : t(`limits.${key}`, { count: plan.limits[key] })}
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}

            <div className={`${styles.planCard} ${styles.enterprise}`}>
              <span className={styles.planName}>Enterprise</span>
              <p>{t("choose.enterprise")}</p>
              <Link href="/contact" className={settingsStyles.secondaryButton}>
                {t("choose.contact")}
              </Link>
            </div>
          </div>
        </section>

        <section className={settingsStyles.section} aria-labelledby="billing-title">
          <div className={settingsStyles.sectionHeading}>
            <h2 id="billing-title">{t("billing.title")}</h2>
            <p>{t("billing.description")}</p>
          </div>

          <div className={settingsStyles.formGrid}>
            <label className={settingsStyles.field}>
              <span>{t("fields.country")}</span>
              <select
                value={country}
                onChange={(event) => setField("country", event.target.value)}
                aria-invalid={fieldErrors.country ? "true" : undefined}
              >
                {countries.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {textField("company_name")}
            {textField("vat_number", {
              label: t(`vat.${vatKind}.label`),
              optional: vatKind === "other",
              placeholder: vatKind === "eu" ? t("vat.eu.placeholder", { country }) : undefined,
              help: t(`vat.${vatKind}.help`),
            })}
            {textField("address")}
            {textField("postal_code", {
              optional: !postalCodeRequired(country),
              placeholder: country === "PT" ? "1000-001" : undefined,
            })}
            {textField("city")}
            {textField("region", { optional: true })}
          </div>

          {submitError ? (
            <p className={settingsStyles.errorMessage} role="alert">
              {submitError}
            </p>
          ) : null}

          {charge ? (
            <p className={styles.total} aria-live="polite">
              {charge.vatCents > 0
                ? t("price.totalPt", {
                    total: money(charge.amountCents),
                    net: money(charge.netCents),
                    vat: money(charge.vatCents),
                  })
                : t("price.totalNoVat", { total: money(charge.amountCents) })}
            </p>
          ) : null}

          <div className={settingsStyles.formFooter}>
            <button
              type="submit"
              className={settingsStyles.primaryButton}
              disabled={!planId || submitting || !overview}
            >
              {submitting ? t("activating") : t("activate")}
            </button>
          </div>
          <p className={settingsStyles.helpText}>{t("paymentNote")}</p>
          <p className={settingsStyles.helpText}>{t("currencyNote")}</p>
        </section>
      </form>
    </main>
  );
}
