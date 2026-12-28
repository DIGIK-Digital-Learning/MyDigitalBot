"use client";

import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import usePermissions from "@/app/PermissionsContext";
import useOrganization from "@/app/hooks/useOrganization";
import { Link } from "@/i18n/navigation";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  hasWhatsappChannel,
  isTeamsDisabled,
  isTeamsTenantMissing,
} from "@/lib/whatsapp/channel";

import styles from "./ChannelPendingBanner.module.css";

/*
 * Organização com canais à espera de ligação (#301): sem o canal do WhatsApp
 * e/ou sem o Teams, nada sai por esse canal. A faixa desaparece quando a
 * DIGIK liga os canais na Administração.
 *
 * Sem o Tenant ID do Teams (#344) é o próprio cliente que resolve: a faixa
 * leva às Integrações, a quem as pode mudar. Com o WhatsApp ligado não
 * aparece: quem só usa WhatsApp não tem nada a resolver, e quem quer usar o
 * Teams vê o aviso no separador Teams de «Enviar mensagem».
 */
export default function ChannelPendingBanner() {
  const translation = useTranslations("ChannelPending");
  const { user } = useAuth();
  const { org } = useOrganization(user);
  const { can } = usePermissions();

  if (!org) return null;

  const missingWhatsapp = !hasWhatsappChannel(org);
  const teamsDisabled = isTeamsDisabled(org);
  const tenantMissing = missingWhatsapp && isTeamsTenantMissing(org);
  if (!missingWhatsapp && !teamsDisabled && !tenantMissing) return null;

  /* À espera da DIGIK. */
  const key =
    missingWhatsapp && teamsDisabled
      ? "bannerBoth"
      : teamsDisabled
        ? "bannerTeams"
        : missingWhatsapp
          ? "bannerWhatsapp"
          : null;

  return (
    <div className={styles.banner} role="status">
      {key ? <p>{translation(key)}</p> : null}
      {tenantMissing ? (
        <p>
          {translation("bannerTeamsTenant")}{" "}
          {can(PERMISSIONS.SETTINGS_INTEGRATIONS) ? (
            <Link href="/settings/integrations">
              {translation("bannerTeamsTenantLink")}
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
