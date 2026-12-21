/**
 * Criação de organizações.
 *
 * Criar a organização e registar o evento no histórico são uma só
 * operação: a route valida o pedido e chama esta função.
 */
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { createOrganization } from "@/lib/repos/organizations/organizations.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";

export async function createOrganizationForUser({ user, name, channelId }) {
  const org = await createOrganization({
    name,
    ownerUserId: user.id,
    channelId,
  });

  await recordAuditEvent(
    { orgId: org?.id, user },
    {
      action: AUDIT_ACTIONS.ORGANIZATION_CREATED,
      entityId: org?.id,
      entityLabel: org?.name ?? name,
    },
  );

  return org;
}
