/**
 * Regras de automação (criar, editar, apagar) com as regras do plano e dos
 * canais.
 *
 * A ordem das verificações importa: decide qual recusa a pessoa vê quando
 * há mais do que um problema. As recusas com corpo próprio (limite do
 * plano, Demo terminada, canal por ligar) saem com throwHttpResponse, para
 * a route devolver o mesmo corpo que o ecrã já conhece.
 */
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { assertAssistantBelongsToOrg } from "@/lib/auth/guards";
import {
  isTriggerAvailable,
  TRIGGER_NOT_AVAILABLE,
} from "@/lib/automations/triggers";
import { throwHttpResponse } from "@/lib/http/httpErrors";
import {
  assertNoActiveInactivityRuleConflict,
  countAutomationRulesByOrg,
  createAutomationRule,
  deleteAutomationRule,
  getOrgAutomationRules,
  updateAutomationRule,
} from "@/lib/repos/automations/automationRules.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { channelBlock } from "@/lib/services/broadcast/whatsappChannel";
import {
  checkPlanActive,
  getOrgLimits,
  hasRoomFor,
  limitReachedBody,
  planExpiredBody,
} from "@/lib/services/plans/planLimits";
import { sanitizeAutomationPayload } from "./automationEngine";

export { getOrgAutomationRules };

/* Canal à espera de ligação (#301): a automação não pode ficar ativa. */
async function assertChannelConnected(orgId, channel) {
  const notConnected = await channelBlock(orgId, channel);
  if (notConnected) throwHttpResponse(notConnected, 409);
}

/* Um gatilho que ainda não dispara não pode ficar ativo (ver triggers.js). */
function assertTriggerAvailable(triggerType) {
  if (isTriggerAvailable(triggerType)) return;

  throwHttpResponse(
    { error: "This trigger is not available yet", code: TRIGGER_NOT_AVAILABLE },
    409,
  );
}

/**
 * Cria uma regra. `input` já vem validado pela route (nome, gatilho e
 * canal presentes; assistantId normalizado).
 */
export async function createAutomationRuleForOrg(orgAuth, input) {
  const { name, triggerType, channel, assistantId, isActive, delayMinutes, payload } = input;

  assertTriggerAvailable(triggerType);

  if (isActive) {
    await assertChannelConnected(orgAuth.orgId, channel);
  }

  /* Limite de automações do plano (#186): contam todas, ativas e inativas. */
  const orgLimits = await getOrgLimits(orgAuth.orgId);

  /* A Demo terminou (#209): ver continua, criar e enviar não. */
  const expired = planExpiredBody(orgLimits);
  if (expired) throwHttpResponse(expired, 403);

  const automationCount = await countAutomationRulesByOrg(orgAuth.orgId);
  if (!hasRoomFor(orgLimits.limits.automations, automationCount)) {
    throwHttpResponse(
      limitReachedBody("AUTOMATION_LIMIT_REACHED", "automations", orgLimits),
      409,
    );
  }

  const safeAssistantId = await assertAssistantBelongsToOrg(
    orgAuth.admin,
    orgAuth.orgId,
    assistantId,
  );

  if (triggerType === "user.inactive" && isActive) {
    await assertNoActiveInactivityRuleConflict({
      organizationId: orgAuth.orgId,
      channel,
      assistantId: safeAssistantId,
    });
  }

  const row = await createAutomationRule({
    organization_id: orgAuth.orgId,
    name,
    trigger_type: triggerType,
    assistant_id: safeAssistantId,
    channel,
    delay_minutes: Math.max(0, Number(delayMinutes || 0)),
    payload: sanitizeAutomationPayload(payload),
    is_active: isActive,
    whatsapp_template_id: null,
  });

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.AUTOMATION_CREATED,
    entityType: "automation_rule",
    entityId: row?.id,
    entityLabel: row?.name ?? name,
    details: { triggerType, channel, isActive },
  });

  return row;
}

function normalizeAssistantId(value, fallback) {
  if (value === undefined) return fallback;
  if (value === "" || value === null) return null;
  return Number(value);
}

/**
 * Edita a regra de orgAuth.rule (carregada pelo guard
 * requireOrgForAutomationRule). `body` são os campos enviados; só os
 * presentes mudam.
 */
export async function updateAutomationRuleForOrg(orgAuth, body) {
  const existing = orgAuth.rule;

  /*
   * A Demo terminou (#209): editar e desativar continuam, ativar uma
   * automação não.
   */
  if (body.is_active === true && !existing.is_active) {
    const active = await checkPlanActive(orgAuth.orgId);
    if (active.body) throwHttpResponse(active.body, 403);
  }

  const patch = {};

  if (body.name !== undefined) patch.name = body.name;
  if (body.trigger_type !== undefined) patch.trigger_type = body.trigger_type;

  if (body.assistant_id !== undefined) {
    patch.assistant_id = normalizeAssistantId(body.assistant_id, null);
    patch.assistant_id = await assertAssistantBelongsToOrg(
      orgAuth.admin,
      orgAuth.orgId,
      patch.assistant_id,
    );
  }

  if (body.channel !== undefined) patch.channel = body.channel;

  if (body.delay_minutes !== undefined) {
    patch.delay_minutes = Math.max(0, Number(body.delay_minutes || 0));
  }

  if (body.payload !== undefined) {
    patch.payload = sanitizeAutomationPayload(body.payload);
  }

  if (body.is_active !== undefined) patch.is_active = body.is_active;

  // O template de abertura é implícito; regras antigas deixam de o guardar.
  if (existing.whatsapp_template_id != null) {
    patch.whatsapp_template_id = null;
  }

  const finalRule = {
    ...existing,
    ...patch,
    assistant_id: normalizeAssistantId(
      patch.assistant_id,
      existing.assistant_id ?? null,
    ),
    is_active:
      patch.is_active !== undefined ? patch.is_active : existing.is_active,
    trigger_type: patch.trigger_type ?? existing.trigger_type,
    channel: patch.channel ?? existing.channel,
    organization_id: orgAuth.orgId,
  };

  /* Pausar e mudar o texto de uma regra antiga continua; ativá-la não. */
  if (
    finalRule.is_active &&
    (!existing.is_active || existing.trigger_type !== finalRule.trigger_type)
  ) {
    assertTriggerAvailable(finalRule.trigger_type);
  }

  /*
   * Canal à espera de ligação (#301): sem o canal, não se ativa uma
   * automação nem se passa uma ativa para esse canal. Editar e desativar as
   * que já existem continua.
   */
  const becomesActiveOnChannel =
    finalRule.is_active &&
    (!existing.is_active || existing.channel !== finalRule.channel);

  if (becomesActiveOnChannel) {
    await assertChannelConnected(orgAuth.orgId, finalRule.channel);
  }

  if (finalRule.trigger_type === "user.inactive" && finalRule.is_active) {
    await assertNoActiveInactivityRuleConflict({
      organizationId: orgAuth.orgId,
      channel: finalRule.channel,
      assistantId: finalRule.assistant_id,
      excludeRuleId: orgAuth.ruleId,
    });
  }

  const updated = await updateAutomationRule(orgAuth.ruleId, patch);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.AUTOMATION_UPDATED,
    entityType: "automation_rule",
    entityId: orgAuth.ruleId,
    entityLabel: updated?.name ?? existing?.name,
    details: { fields: Object.keys(patch) },
  });

  return updated;
}

/** Apaga a regra de orgAuth.rule e regista no histórico. */
export async function deleteAutomationRuleForOrg(orgAuth) {
  await deleteAutomationRule(orgAuth.ruleId);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.AUTOMATION_DELETED,
    entityType: "automation_rule",
    entityId: orgAuth.ruleId,
    entityLabel: orgAuth.rule?.name,
    details: {
      triggerType: orgAuth.rule?.trigger_type ?? null,
      channel: orgAuth.rule?.channel ?? null,
    },
  });
}
