import { getUserById } from "@/lib/repos/users/user.repo";
import { getActiveAutomationRules } from "@/lib/repos/automations/automationRules.repo";
import { createAutomationRunIfMissing } from "@/lib/repos/automations/automationRuns.repo";
import { recordSystemAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";

function addMinutes(baseTime, minutes) {
  const date = new Date(baseTime);
  return new Date(date.getTime() + Number(minutes || 0) * 60 * 1000);
}

function hasWhatsappDestination(user) {
  return Boolean(
    user?.phone_number || (user?.phone_country_code && user?.phone_national),
  );
}

function hasTeamsIdentity(user) {
  return Boolean(
    user?.teams_aad_object_id || user?.teams_from_id || user?.email,
  );
}

const CLIENT_CONTROLLED_SECURITY_FIELDS = new Set([
  "orgId",
  "organizationId",
  "organization_id",
  "automationRunId",
  "automationRuleId",
  "scheduledBroadcastId",
  "createdByUserId",
  "sendGroupId",
  "chainMetadata",
  "recipients",
  "userIds",
  "template",
  "whatsappTemplateId",
  "openingBody",
  "openingOnly",
]);

export function sanitizeAutomationPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(payload).filter(
      ([key]) => !CLIENT_CONTROLLED_SECURITY_FIELDS.has(key),
    ),
  );
}

function buildDefaultTriggerKey({
  type,
  userId,
  assistantId = null,
  sourceMessageRowId = null,
}) {
  if (type === "user.created") {
    return `user.created:${userId}`;
  }

  if (type === "message.read" || type === "message.unread") {
    return `${type}:${sourceMessageRowId ?? userId}`;
  }

  return `${type}:${userId}:${assistantId ?? "none"}:${sourceMessageRowId ?? "none"}`;
}

// Sem assistente no evento, contam todos os atribuídos ao utilizador (#133).
function getContextAssistantIds({ user, assistantId }) {
  if (assistantId != null) return [Number(assistantId)];

  const assigned = (user?.assistant_ids || []).map(Number);
  if (assigned.length) return assigned;

  return user?.assistant_id != null ? [Number(user.assistant_id)] : [];
}

function shouldRuleApplyToContext({ rule, user, assistantId }) {
  if (rule.assistant_id != null) {
    const contextIds = getContextAssistantIds({ user, assistantId });
    if (!contextIds.includes(Number(rule.assistant_id))) return false;
  }

  if (rule.channel === "whatsapp" && !hasWhatsappDestination(user)) {
    return false;
  }

  if (rule.channel === "teams" && !hasTeamsIdentity(user)) {
    return false;
  }

  return true;
}

export async function queueAutomationRunForRule({
  rule,
  user,
  userId,
  assistantId = null,
  sourceMessageRowId = null,
  baseTime = new Date(),
  triggerKey = null,
  payload = {},
}) {
  const effectiveUser = user ?? (await getUserById(userId));
  if (!effectiveUser) return null;

  if (!shouldRuleApplyToContext({ rule, user: effectiveUser, assistantId })) {
    return null;
  }

  // Uma regra de um assistente corre em nome desse assistente.
  const effectiveAssistantId =
    assistantId ?? rule.assistant_id ?? effectiveUser.assistant_id ?? null;

  const effectiveTriggerKey =
    triggerKey ||
    buildDefaultTriggerKey({
      type: rule.trigger_type,
      userId: effectiveUser.id,
      assistantId: effectiveAssistantId,
      sourceMessageRowId,
    });

  const scheduledFor = addMinutes(baseTime, rule.delay_minutes).toISOString();

  const mergedPayload = {
    ...sanitizeAutomationPayload(rule.payload),
    _automation: {
      triggerType: rule.trigger_type,
      triggerAt: new Date(baseTime).toISOString(),
      sourceMessageRowId: sourceMessageRowId ?? null,
      eventPayload: payload,
    },
  };

  const run = await createAutomationRunIfMissing({
    rule_id: rule.id,
    organization_id: rule.organization_id,
    user_id: effectiveUser.id,
    assistant_id: effectiveAssistantId,
    channel: rule.channel,
    trigger_type: rule.trigger_type,
    trigger_key: effectiveTriggerKey,
    source_message_row_id: sourceMessageRowId,
    scheduled_for: scheduledFor,
    payload: mergedPayload,
  });

  /*
   * Só há registo quando o run foi mesmo criado. Um null
   * significa que já existia um run para este gatilho.
   */
  if (run) {
    await recordSystemAuditEvent(rule.organization_id, {
      action: AUDIT_ACTIONS.AUTOMATION_TRIGGERED,
      entityType: "automation_rule",
      entityId: rule.id,
      entityLabel: rule.name,
      details: {
        triggerType: rule.trigger_type,
        channel: rule.channel,
        userId: effectiveUser.id,
        userName: effectiveUser.name ?? null,
        scheduledFor,
      },
    });
  }

  return run;
}

export async function emitAutomationEvent({
  type,
  organizationId,
  userId,
  assistantId = null,
  sourceMessageRowId = null,
  baseTime = new Date(),
  triggerKey = null,
  payload = {},
  channels = null,
}) {
  const user = await getUserById(userId);
  if (!user) return [];

  const rules = (
    await getActiveAutomationRules({
      organizationId,
      triggerType: type,
    })
  ).filter((rule) => !channels || channels.includes(rule.channel));

  if (!rules.length) return [];

  const createdRuns = [];

  for (const rule of rules) {
    const run = await queueAutomationRunForRule({
      rule,
      user,
      assistantId,
      sourceMessageRowId,
      baseTime,
      triggerKey,
      payload,
    });

    if (run) {
      createdRuns.push(run);
    }
  }

  return createdRuns;
}
