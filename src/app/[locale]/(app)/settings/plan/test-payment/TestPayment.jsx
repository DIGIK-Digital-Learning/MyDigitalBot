"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { FlaskConical } from "lucide-react";

import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { settleTestPayment } from "@/lib/billing/billing.api";

import settingsStyles from "../../settings.module.css";
import styles from "../plan.module.css";

/*
 * Pagamento de teste: o papel que o Stripe Checkout vai ter. «Pagar» faz de
 * conta que o fornecedor confirmou o pagamento; «Falhar», que o recusou.
 */
export default function TestPayment() {
  const t = useTranslations("Billing.testPayment");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const purchaseId = Number(searchParams.get("purchase"));
  const { user } = useAuth();
  const { org } = useOrganization(user);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function settle(outcome) {
    if (!org?.id || !purchaseId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await settleTestPayment(org.id, purchaseId, outcome);
      const prefix = locale === "en" ? "/en" : "";
      const result = outcome === "paid" ? "success" : "failed";
      window.location.assign(`${prefix}/settings/plan?purchase=${purchaseId}&result=${result}`);
    } catch {
      setError(t("error"));
      setBusy(false);
    }
  }

  return (
    <main className={settingsStyles.page}>
      <section className={`${settingsStyles.section} ${styles.testPayment}`}>
        <FlaskConical size={32} aria-hidden="true" />
        <h1>{t("title")}</h1>
        <p>{t("description")}</p>
        {error ? (
          <p className={settingsStyles.errorMessage} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.testActions}>
          <button
            type="button"
            className={settingsStyles.primaryButton}
            disabled={busy || !org?.id}
            onClick={() => settle("paid")}
          >
            {t("pay")}
          </button>
          <button
            type="button"
            className={settingsStyles.secondaryButton}
            disabled={busy || !org?.id}
            onClick={() => settle("failed")}
          >
            {t("fail")}
          </button>
        </div>
      </section>
    </main>
  );
}
