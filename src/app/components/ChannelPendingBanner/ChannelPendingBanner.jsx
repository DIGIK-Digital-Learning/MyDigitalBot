"use client";

import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { hasTeamsChannel, hasWhatsappChannel } from "@/lib/whatsapp/channel";

import styles from "./ChannelPendingBanner.module.css";

/*
 * Organização com canais à espera de ligação (#301): sem o canal do WhatsApp
 * e/ou sem o Teams, nada sai por esse canal. A faixa desaparece quando a
 * DIGIK liga os canais na Administração.
 */
export default function ChannelPendingBanner() {
  const translation = useTranslations("ChannelPending");
  const { user } = useAuth();
  const { org } = useOrganization(user);

  if (!org) return null;

  const missingWhatsapp = !hasWhatsappChannel(org);
  const missingTeams = !hasTeamsChannel(org);
  if (!missingWhatsapp && !missingTeams) return null;

  const key =
    missingWhatsapp && missingTeams
      ? "bannerBoth"
      : missingTeams
        ? "bannerTeams"
        : "bannerWhatsapp";

  return (
    <div className={styles.banner} role="status">
      {translation(key)}
    </div>
  );
}
