"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Script from "next/script";
import { useLocale, useTranslations } from "next-intl";

import LoaderLink from "../../(marketing)/components/TopLoader/LoaderLink";
import styles from "../login/login.module.css";
import signupStyles from "./signup.module.css";
import { submitSignup } from "./actions";

/* Pela ordem do formulário; «OTHER» fica no fim. */
const COUNTRIES = [
  "PT", "ES", "FR", "GB", "IE", "DE", "IT", "NL", "BE", "CH", "LU",
  "BR", "AO", "MZ", "CV", "US", "OTHER",
];

/*
 * Registo de uma empresa (#246). Não pede palavra-passe: chega um email
 * «Confirma o teu email» e o link leva a escolhê-la. A organização nasce na
 * primeira entrada, com a Demo de 7 dias.
 */
export default function SignupForm({ turnstileSiteKey }) {
  const t = useTranslations("Auth.signup");
  const locale = useLocale();

  const [form, setForm] = useState({
    name: "",
    email: "",
    company: "",
    country: locale === "en" ? "" : "PT",
    acceptTerms: false,
  });
  const [status, setStatus] = useState("idle"); // idle | loading | sent
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const widgetRef = useRef(null);
  const widgetIdRef = useRef(null);

  function renderTurnstile() {
    if (!turnstileSiteKey || !window.turnstile || !widgetRef.current) return;
    if (widgetIdRef.current !== null) return;
    widgetIdRef.current = window.turnstile.render(widgetRef.current, {
      sitekey: turnstileSiteKey,
      language: locale,
      callback: (token) => setCaptchaToken(token),
      "expired-callback": () => setCaptchaToken(""),
      "error-callback": () => setCaptchaToken(""),
    });
  }

  useEffect(() => {
    renderTurnstile();
  });

  function setField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setStatus("loading");

    const result = await submitSignup({ ...form, locale, captchaToken });

    if (result?.ok) {
      setStatus("sent");
      return;
    }

    setStatus("idle");
    setError(t(`errors.${result?.error || "failed"}`));
    if (widgetIdRef.current !== null) {
      window.turnstile?.reset(widgetIdRef.current);
      setCaptchaToken("");
    }
  }

  const disabled = status === "loading";
  const needsCaptcha = Boolean(turnstileSiteKey);

  return (
    <main className={styles.page}>
      {needsCaptcha ? (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onLoad={renderTurnstile}
        />
      ) : null}

      <LoaderLink href="/" className={styles.brand}>
        <Image
          src="/images/Logos/Logo cores.png"
          alt="MyDigitalBot logo"
          width={2047}
          height={276}
          className={styles.logoMark}
          priority
          unoptimized
        />
      </LoaderLink>

      {status === "sent" ? (
        <div className={styles.card} role="status">
          <h1 className={styles.title}>{t("sentTitle")}</h1>
          <p className={signupStyles.text}>{t("sent", { email: form.email })}</p>
          <p className={signupStyles.hint}>{t("sentHint")}</p>
          <LoaderLink href={`/${locale}/login`} className={styles.link}>
            {t("backToLogin")}
          </LoaderLink>
        </div>
      ) : (
        <form className={styles.card} onSubmit={handleSubmit}>
          <h1 className={styles.title}>{t("title")}</h1>
          <p className={signupStyles.hint}>{t("subtitle")}</p>

          <label className={styles.label} htmlFor="signup-name">
            {t("name")}
          </label>
          <input
            id="signup-name"
            className={styles.input}
            autoComplete="name"
            maxLength={120}
            value={form.name}
            onChange={(e) => setField("name", e.target.value)}
            required
            disabled={disabled}
          />

          <label className={styles.label} htmlFor="signup-email">
            {t("email")}
          </label>
          <input
            id="signup-email"
            className={styles.input}
            type="email"
            autoComplete="email"
            maxLength={254}
            placeholder={t("emailPlaceholder")}
            value={form.email}
            onChange={(e) => setField("email", e.target.value)}
            required
            disabled={disabled}
          />

          <label className={styles.label} htmlFor="signup-company">
            {t("company")}
          </label>
          <input
            id="signup-company"
            className={styles.input}
            autoComplete="organization"
            maxLength={120}
            value={form.company}
            onChange={(e) => setField("company", e.target.value)}
            required
            disabled={disabled}
          />

          <label className={styles.label} htmlFor="signup-country">
            {t("country")}
          </label>
          <select
            id="signup-country"
            className={styles.input}
            value={form.country}
            onChange={(e) => setField("country", e.target.value)}
            required
            disabled={disabled}
          >
            <option value="" disabled>
              {t("countryPlaceholder")}
            </option>
            {COUNTRIES.map((code) => (
              <option key={code} value={code}>
                {t(`countries.${code}`)}
              </option>
            ))}
          </select>

          <label className={signupStyles.terms}>
            <input
              type="checkbox"
              checked={form.acceptTerms}
              onChange={(e) => setField("acceptTerms", e.target.checked)}
              required
              disabled={disabled}
            />
            <span>
              {t.rich("terms", {
                terms: (chunks) => (
                  <a
                    href={`/${locale}/legal?doc=terms-of-service`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {chunks}
                  </a>
                ),
                privacy: (chunks) => (
                  <a
                    href={`/${locale}/legal?doc=privacy-policy`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {chunks}
                  </a>
                ),
              })}
            </span>
          </label>

          {needsCaptcha ? <div ref={widgetRef} className={signupStyles.captcha} /> : null}

          <button
            type="submit"
            className={styles.btnPrimary}
            data-state={status}
            disabled={disabled || (needsCaptcha && !captchaToken)}
          >
            <span className={styles.btnLabel}>{t("submit")}</span>
            {status === "loading" && (
              <span className={styles.spinner} role="status" aria-label={t("working")} />
            )}
          </button>

          <LoaderLink href={`/${locale}/login`} className={styles.link}>
            {t("haveAccount")}
          </LoaderLink>

          {error && <p className={styles.message}>{error}</p>}
        </form>
      )}
    </main>
  );
}
