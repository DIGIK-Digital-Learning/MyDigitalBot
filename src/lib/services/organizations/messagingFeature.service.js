/**
 * Funcionalidades de mensagens da organização, por canal. Hoje só existe
 * uma: as correntes de leitura (read chains) no WhatsApp.
 */
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import {
  getOrganizationMessagingFeature,
  setReadChainsEnabled,
} from "@/lib/repos/organizations/organizationMessagingFeature.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";

/* Sem registo na base de dados, a funcionalidade está desligada. */
export async function getMessagingFeature({ orgId, channel }) {
  const feature = await getOrganizationMessagingFeature({
    organizationId: orgId,
    channel,
  });

  return (
    feature ?? {
      organization_id: orgId,
      channel,
      read_chains_enabled: false,
    }
  );
}

/* Liga ou desliga as correntes de leitura e regista no histórico. */
export async function updateReadChainsEnabled(orgAuth, { channel, enabled }) {
  const feature = await setReadChainsEnabled({
    organizationId: orgAuth.orgId,
    channel,
    enabled,
  });

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.ORGANIZATION_SETTINGS_UPDATED,
    entityId: orgAuth.orgId,
    details: {
      setting: "read_chains_enabled",
      channel,
      enabled,
    },
  });

  return feature;
}
