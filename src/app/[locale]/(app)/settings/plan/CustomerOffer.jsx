"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import { netFromGross } from "@/lib/billing/vat";

import settingsStyles from "../settings.module.css";
import styles from "./plan.module.css";
import useCustomerOffer from "./useCustomerOffer";

const CONTACT = "mailto:geral@digik.pt";

/*
 * Proposta à medida do cliente (#333), em destaque no topo da página. Por
 * agora aceita-se e a DIGIK trata do pagamento; com o Stripe passa a pagar-se
 * aqui. Sem proposta não mostra nada.
 */
export default function CustomerOffer({ orgId, money, formatDate }) {
  const t = useTranslations("Billing");
  const { offer, busy, accept } = useCustomerOffer(orgId);
  if (!offer) return null;

  return (
    <section
      className={`${settingsStyles.section} ${styles.offer}`}
      aria-labelledby="custom-offer-title"
    >
      <div className={settingsStyles.sectionHeading}>
        <h2 id="custom-offer-title">{t("offer.title", { name: offer.name })}</h2>
        <p>{t(`offer.${offer.status}`, { date: formatDate(offer.expiresAt) })}</p>
      </div>

      <span className={styles.planPrice}>
        <strong>{t("price.gross", { price: money(offer.amountCents) })}</strong>
        <small>{t("price.net", { price: money(netFromGross(offer.amountCents)) })}</small>
      </span>

      <ul className={`${styles.limits} ${styles.offerLimits}`}>
        {Object.entries(offer.limits).map(([key, limit]) => (
          <li key={key}>
            <Check size={14} aria-hidden="true" />
            {limit == null
              ? t(`limitsUnlimited.${key}`)
              : t(`limits.${key}`, { count: limit })}
          </li>
        ))}
      </ul>

      <div className={styles.offerActions}>
        {offer.status === "sent" ? (
          <button
            type="button"
            className={settingsStyles.primaryButton}
            disabled={busy}
            onClick={accept}
          >
            {t("offer.accept")}
          </button>
        ) : null}
        <a href={CONTACT} className={settingsStyles.secondaryButton}>
          {t("choose.contact")}
        </a>
      </div>
    </section>
  );
}
