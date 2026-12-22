/**
 * Grupos (tags) dos utilizadores: ler, criar, editar e apagar, com registo
 * no histórico. A route valida o pedido (nome, cor, is_archived) e o acesso;
 * o nome repetido (23505) chega à route como erro da base de dados.
 */
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { getSessionReadClient } from "@/lib/db/readAccess";
import {
  createTag,
  deleteTag,
  getTagsInOrg,
  updateTag,
} from "@/lib/repos/users/tag.repo.js";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";

/** As tags da organização, lidas com a sessão de quem pede (RLS). */
export async function listTagsForOrg(orgAuth) {
  const data = await getTagsInOrg(getSessionReadClient(orgAuth), orgAuth.orgId);

  return Array.isArray(data) ? data : [];
}

export async function createTagForOrg(orgAuth, { name, color }) {
  const tag = await createTag(orgAuth.admin, {
    orgId: orgAuth.orgId,
    name,
    color,
  });

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.TAG_CREATED,
    entityId: tag?.id,
    entityLabel: tag?.name ?? name,
    details: { color: tag?.color ?? color },
  });

  return tag;
}

/** Edita orgAuth.tagId (requireOrgForTag) com o patch já validado. */
export async function updateTagForOrg(orgAuth, patch) {
  const updated = await updateTag(orgAuth.admin, orgAuth.tagId, patch);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.TAG_UPDATED,
    entityId: orgAuth.tagId,
    entityLabel: updated?.name ?? orgAuth.tag?.name,
    details: { fields: Object.keys(patch) },
  });

  return updated;
}

export async function deleteTagForOrg(orgAuth) {
  await deleteTag(orgAuth.admin, orgAuth.tagId);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.TAG_DELETED,
    entityId: orgAuth.tagId,
    entityLabel: orgAuth.tag?.name,
    details: { color: orgAuth.tag?.color ?? null },
  });
}
