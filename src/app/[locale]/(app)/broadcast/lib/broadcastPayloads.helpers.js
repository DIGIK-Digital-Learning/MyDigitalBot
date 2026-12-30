/*
 * Regras puras dos destinatários e dos pedidos de envio: a lista de
 * colaboradores, os filtros e o corpo de cada pedido.
 */

import {
  chainStepQuestionPayload,
  normalizeDelayMinutes,
} from "./chainSteps.helpers";
import { normalizeTrackedLinks } from "./composer.helpers";

/* A API devolve nomes em snake_case e camelCase; aqui ficam todos iguais. */
export function normalizeBroadcastUsers(users) {
  return (users || []).map((u) => ({
    ...u,
    id: u.id,
    name: u.name,
    phone_number: u.phone_number ?? u.phoneNumber ?? "",
    whatsapp_bsuid: u.whatsapp_bsuid ?? u.whatsappBsuid ?? "",
    whatsapp_username: u.whatsapp_username ?? u.whatsappUsername ?? "",
    bird_contact_id: u.bird_contact_id ?? u.birdContactId ?? "",
    email: u.email ?? "",
    tagIds: u.tag_ids ?? (u.tags || []).map((t) => t.id),
    assistantId: u.assistant_id ?? null,
    assistantIds: u.assistant_ids ?? (u.assistant_id ? [u.assistant_id] : []),
  }));
}

/*
 * Pesquisa, grupos (todos) e assistentes (algum). No WhatsApp só entra quem
 * tem por onde receber.
 */
/* No WhatsApp só recebe quem tem telefone ou outra identificação da Meta. */
export function canReceiveOn(user, channel) {
  return (
    channel !== "whatsapp" ||
    Boolean(user.phone_number || user.whatsapp_bsuid || user.bird_contact_id)
  );
}

export function filterBroadcastUsers(
  normalizedUsers,
  { q, selectedTagIds, selectedAssistantIds, channel },
) {
  const term = q.trim().toLowerCase();

  return normalizedUsers.filter((u) => {
    const textHay = `${u.name || ""} ${u.phone_number || ""}
        ${u.whatsapp_username || ""} ${u.whatsapp_bsuid}
         ${u.email || ""}`.toLowerCase();

    const textOk = !term || textHay.includes(term);

    const tagsOk =
      selectedTagIds.length === 0 ||
      selectedTagIds.every((id) => (u.tagIds || []).includes(id));

    const assistantOk =
      selectedAssistantIds.length === 0 ||
      selectedAssistantIds.some((id) => u.assistantIds.includes(id));

    return canReceiveOn(u, channel) && textOk && tagsOk && assistantOk;
  });
}

export function buildRecipients(chosen) {
  return chosen
    .filter((u) => canReceiveOn(u, "whatsapp"))
    .map((u) => ({
      userId: u.id,
      name: u.name || null,
      phoneNumber: u.phone_number || null,
      whatsappBsuid: u.whatsapp_bsuid || null,
      whatsappUsername: u.whatsapp_username || null,
      birdContactId: u.bird_contact_id || null,
    }));
}

/*
 * Pergunta do envio, conforme o tipo escolhido. Os anexos e os links
 * seguem no payload como na mensagem em branco.
 */
export function composerQuestionPayload({
  composeMode,
  quiz,
  survey,
  openQuestion,
}) {
  if (composeMode === "survey") return { kind: "survey", ...survey };
  if (composeMode === "question") return { kind: "open", ...openQuestion };

  if (composeMode === "quiz") {
    return {
      kind: "quiz",
      body: quiz.body,
      options: quiz.options,
      feedbackCorrect: quiz.feedbackCorrect,
      feedbackIncorrect: quiz.feedbackIncorrect,
    };
  }

  return null;
}

export function buildBroadcastPayload({
  channel,
  orgId,
  question,
  message,
  imageUrls,
  files,
  trackedLinks,
  chosen,
}) {
  if (channel === "whatsapp") {
    return {
      orgId,
      message: question ? "" : message,
      imageUrls,
      files,
      trackedLinks,
      recipients: buildRecipients(chosen),
      ...(question ? { question } : {}),
    };
  }

  return {
    orgId,
    userIds: chosen.map((u) => u.id),
    message: question ? "" : message,
    files,
    trackedLinks,
    ...(question ? { question } : {}),
  };
}

export function buildChainPayload({
  orgId,
  createdByUserId,
  channel,
  chosen,
  chainSteps,
}) {
  return {
    orgId,
    createdByUserId,
    channel,
    recipients:
      channel === "whatsapp"
        ? buildRecipients(chosen)
        : chosen.map((u) => ({ userId: u.id })),
    steps: chainSteps.map((step, index) => {
      const question = chainStepQuestionPayload(step);

      return {
        message: question ? "" : step.message || "",
        files: Array.isArray(step.files) ? step.files : [],
        trackedLinks: normalizeTrackedLinks(step.trackedLinks),
        question,
        delayAfterPreviousReadMinutes:
          index === 0
            ? 0
            : normalizeDelayMinutes(step.delayAfterPreviousReadMinutes),
      };
    }),
  };
}

export function buildGroupPayload({
  orgId,
  selectedGroups,
  message,
  files,
  imageUrls,
}) {
  return {
    orgId,
    groupIds: [...selectedGroups],
    message,
    files,
    imageUrls,
  };
}
