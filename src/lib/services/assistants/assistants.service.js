/**
 * Assistentes: criar, editar e apagar, com as regras do plano.
 *
 * Os assistentes vivem só na base de dados (sem objeto Assistant na
 * OpenAI): a próxima chamada à Responses API lê estes valores
 * diretamente. As recusas saem com throwHttpResponse, para a route
 * devolver o mesmo corpo de sempre.
 */
import { assistantTextTooLong } from "@/lib/assistants/assistantTextLimits";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { throwHttpResponse } from "@/lib/http/httpErrors";
import { AI_MODELS } from "@/lib/openai/models";
import {
  countAssistantsByOrg,
  createAssistant,
  deleteAssistant,
  getAssistantsInOrg,
  updateAssistant,
} from "@/lib/repos/assistants/assistants.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import {
  getOrgLimits,
  hasRoomFor,
  limitKeepingCurrent,
  limitReachedBody,
  planExpiredBody,
} from "@/lib/services/plans/planLimits";

export { getAssistantsInOrg };

/* Título até 80 caracteres e descrição até 200. */
function assertTextFits(fields, current) {
  const textTooLong = assistantTextTooLong(fields, current);
  if (textTooLong) {
    throwHttpResponse({ error: "Assistant text is too long", ...textTooLong }, 400);
  }
}

/* Tamanho das instruções (#185). */
function assertInstructionsFit(instructions, orgLimits, currentLength) {
  const instructionsLimit = limitKeepingCurrent(
    orgLimits.limits.assistantInstructionChars,
    currentLength,
  );

  if (instructionsLimit !== null && String(instructions ?? "").length > instructionsLimit) {
    throwHttpResponse(
      {
        ...limitReachedBody("INSTRUCTIONS_TOO_LONG", "assistantInstructionChars", orgLimits),
        limit: instructionsLimit,
      },
      400,
    );
  }
}

/**
 * Cria um assistente. `name` já vem validado (não vazio) pela route.
 */
export async function createAssistantForOrg(orgAuth, { name, description, instructions }) {
  assertTextFits({ name, description });

  /* Limite de assistentes do plano (Demo = 1). */
  const orgLimits = await getOrgLimits(orgAuth.orgId);

  /* A Demo terminou (#209): ver continua, criar e enviar não. */
  const expired = planExpiredBody(orgLimits);
  if (expired) throwHttpResponse(expired, 403);

  const assistantCount = await countAssistantsByOrg(orgAuth.orgId);
  if (!hasRoomFor(orgLimits.limits.assistants, assistantCount)) {
    throwHttpResponse(
      limitReachedBody("ASSISTANT_LIMIT_REACHED", "assistants", orgLimits),
      409,
    );
  }

  /* Um assistente novo tem o limite do plano. */
  assertInstructionsFit(instructions, orgLimits);

  /*
   * #250: o modelo é o da app, igual para todos; o que vier no pedido não
   * conta. Fica gravado só como registo do modelo com que foi criado.
   */
  const model = AI_MODELS.text;

  const assistant = await createAssistant({
    organizationId: orgAuth.orgId,
    name,
    description: description ?? null,
    instructions: instructions ?? null,
    model,
    /* O 6 Luna não aceita temperature nem top_p (#250). */
    top_p: null,
    temperature: null,
  });

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.ASSISTANT_CREATED,
    entityId: assistant?.id,
    entityLabel: assistant?.name ?? name,
    details: { model },
  });

  return assistant;
}

/**
 * Edita orgAuth.assistant (carregado pelo guard requireOrgForAssistant).
 * `patch` já vem limpo pela route (só name, description, instructions).
 */
export async function updateAssistantForOrg(orgAuth, patch) {
  /* Um assistente gravado antes dos limites pode ficar com o tamanho que já tinha. */
  assertTextFits(patch, orgAuth.assistant);

  /*
   * Só quando o pedido muda as instruções. Quem já estava acima do limite
   * pode guardar até ao tamanho que já tinha.
   */
  if (patch.instructions !== undefined) {
    const orgLimits = await getOrgLimits(orgAuth.orgId);
    const currentLength = String(orgAuth.assistant?.instructions ?? "").length;
    assertInstructionsFit(patch.instructions, orgLimits, currentLength);
  }

  const updated = await updateAssistant(orgAuth.assistantId, patch);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.ASSISTANT_UPDATED,
    entityId: orgAuth.assistantId,
    entityLabel: updated?.name ?? orgAuth.assistant?.name,
    details: { fields: Object.keys(patch) },
  });

  return updated;
}

/** Apaga orgAuth.assistant (só na base de dados) e regista no histórico. */
export async function deleteAssistantForOrg(orgAuth) {
  await deleteAssistant(orgAuth.assistantId);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.ASSISTANT_DELETED,
    entityId: orgAuth.assistantId,
    entityLabel: orgAuth.assistant?.name,
    details: { model: orgAuth.assistant?.model ?? null },
  });
}
