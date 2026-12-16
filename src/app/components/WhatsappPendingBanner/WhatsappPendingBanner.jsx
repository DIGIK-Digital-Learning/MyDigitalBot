"use client";

import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { hasWhatsappChannel } from "@/lib/whatsapp/channel";

import styles from "./WhatsappPendingBanner.module.css";

/*
 * Organização à espera de ligação do WhatsApp (#301): ainda não tem canal,
 * por isso nada sai por WhatsApp. A faixa desaparece quando a DIGIK liga o
 * canal na Administração.
 */
export default function WhatsappPendingBanner() {
  const translation = useTranslations("WhatsappPending");
  const { user } = useAuth();
  const { org } = useOrganization(user);

  if (!org || hasWhatsappChannel(org)) return null;

  return (
    <div className={styles.banner} role="status">
      {translation("banner")}
    </div>
  );
}
