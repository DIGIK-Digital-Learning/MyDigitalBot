import {
  getOrganization,
  getOrganizationByChannelId,
} from "@/lib/repos/organizations/organizations.repo";
import { updateUserWhatsappIdentity } from "@/lib/repos/users/user.repo";
import { handleQuestionReply } from "@/lib/services/questions/handleQuestionReply";
import { claimCollaboratorWeeklyMessage } from "@/lib/services/plans/collaboratorWeeklyLimit";
import { checkCollaboratorPlanActive } from "@/lib/services/plans/planExpiredNotice";
import { handleAssistantSwitch } from "@/lib/services/assistants/handleAssistantSwitch";
import { withConversationLanguage } from "@/lib/services/bot/conversationLanguage";
import { botLocale, detectMessageLanguage } from "@/lib/bot/botLanguage";
import { botText } from "@/lib/bot/botTexts";
import { normalizeId } from "@/lib/conversations/conversationItems";
import {
  extractInboundMessage,
  extractReadInteraction,
} from "@/lib/whatsapp/birdEvent";
import { sendBirdMessage } from "@/lib/services/whatsapp/sendBirdMessage";
import { answerWithAssistant } from "@/lib/services/whatsapp/webhook/assistantAnswer";
import { handlePendingOutreach } from "@/lib/services/whatsapp/webhook/openingGate";
import { resolveQuestionThread } from "@/lib/services/whatsapp/webhook/questionThread";
import { handleReadInteraction } from "@/lib/services/whatsapp/webhook/readInteraction";
import { findUserFromWhatsappIdentity } from "@/lib/services/whatsapp/webhook/whatsappUser";

const textBody = (text) => ({ type: "text", text: { text } });

/*
 * A organização vem só do canal do Bird por onde a mensagem entrou, nunca do
 * que o evento diz sobre quem escreveu.
 */
async function resolveChannelOrganization(sentChannelId) {
  let channelOrganization;

  try {
    channelOrganization = await getOrganizationByChannelId(sentChannelId);
  } catch (err) {
    console.error("Could not resolve organization by channel_id", {
      sentChannelId,

      message: err?.message || String(err),
    });

    throw new Error("Could not resolve webhook organization");
  }

  if (!channelOrganization) {
    console.warn("Inbound WhatsApp channel has no organization", {
      sentChannelId,
    });
  }

  return channelOrganization;
}

/**
 * Trata um evento do Bird já validado e gravado. Cada passo que trata a
 * mensagem termina aqui; só o que sobra chega ao assistente. A ordem conta:
 *
 *   lida → organização → contacto → plano → mensagens em espera
 *        → troca de assistente → pergunta → limite semanal → assistente
 */
export async function handleWhatsappEvent(evt) {
  const readInteraction = extractReadInteraction(evt);

  if (readInteraction) {
    await handleReadInteraction(readInteraction);

    return;
  }

  const inbound = extractInboundMessage(evt);

  if (!inbound) return;

  const { identity, contactId, sentChannelId, inboundMsgId, typedText } =
    inbound;

  if (!sentChannelId) {
    console.warn("Inbound WhatsApp event missing channelId", {
      inboundMsgId,
      identity,
    });

    return;
  }

  if (!identity.phoneNumber && !identity.whatsappBsuid && !contactId) {
    console.warn("Inbound WhatsApp event missing usable identity", {
      identity,
      sentChannelId,
    });

    return;
  }

  const channelOrganization = await resolveChannelOrganization(sentChannelId);

  if (!channelOrganization) return;

  /*
   * Find the WhatsApp user scoped to the
   * channel organization.
   */
  let user = await findUserFromWhatsappIdentity(
    identity,
    channelOrganization.id,
  );

  if (user && Number(user.organization_id) !== Number(channelOrganization.id)) {
    throw new Error("Webhook user does not belong to channel organization");
  }

  if (user) {
    user = await updateUserWhatsappIdentity(user.id, identity);
  }

  /*
   * #241: a língua em que o bot responde. Começa na da organização e
   * passa à do colaborador quando ele escreve claramente noutra.
   */
  if (user) {
    user = await withConversationLanguage(user, typedText);
  }

  if (!user) {
    const response = await sendBirdMessage({
      channelId: sentChannelId,
      contactId,
      phoneNumber: identity.phoneNumber,
      whatsappBsuid: identity.whatsappBsuid,
      body: textBody(
        botText(
          detectMessageLanguage(typedText) ||
            botLocale({ organization: channelOrganization }),
          "whatsappNotRegistered",
        ),
      ),
    });

    if (!response.ok) {
      console.error("Failed to send unregistered message:", response.data);
    }

    return;
  }

  const sendToContact = (channelId, body) =>
    sendBirdMessage({
      channelId,
      contactId,
      phoneNumber: identity.phoneNumber || user.phone_number,
      whatsappBsuid: identity.whatsappBsuid || user.whatsapp_bsuid,
      body,
    });

  /*
   * A Demo da empresa terminou (#209): o assistente
   * não responde (nem às perguntas nem às mensagens
   * pendentes). Só a primeira mensagem recebe o aviso.
   */
  const planActive = await checkCollaboratorPlanActive({
    organization: channelOrganization,
    user,
    channel: "whatsapp",
  });

  if (!planActive.allowed) {
    if (planActive.notice) {
      await sendToContact(sentChannelId, textBody(planActive.notice));
    }

    console.log("Organization plan has expired", {
      userId: user.id,

      inboundMsgId,

      notified: Boolean(planActive.notice),
    });

    return;
  }

  /*
   * Pending outreach has priority over
   * normal AI conversation handling.
   */
  if (await handlePendingOutreach({ user, inbound })) return;

  /*
   * Resolve organization from the user too,
   * and verify that it matches the inbound
   * Bird channel organization.
   */
  const organization = await getOrganization(user.organization_id);

  if (!organization) {
    console.warn("Organization not found for user", user.id);

    return;
  }

  if (Number(organization.id) !== Number(channelOrganization.id)) {
    throw new Error(
      "User organization does not match webhook channel organization",
    );
  }

  const reply = (body) =>
    sendToContact(normalizeId(organization.channel_id) || sentChannelId, body);

  /*
   * Quem tem vários assistentes pede a lista com uma
   * palavra-chave e escolhe com quem quer falar. Vem
   * antes das perguntas para a palavra-chave não contar
   * como resposta a uma pergunta aberta.
   */
  const switchResult = await handleAssistantSwitch({
    user,
    organization,
    payload: evt.payload,
    inboundMsgId,
    contactId,
    send: ({ text: menuText, actions, list }) =>
      reply(
        list
          ? {
              type: "list",
              list: {
                text: menuText,
                items: list.items,
                metadata: { button: { label: list.buttonLabel } },
              },
            }
          : {
              type: "text",
              text: {
                text: menuText,
                ...(actions?.length ? { actions } : {}),
              },
            },
      ),
  });

  if (switchResult.handled) {
    console.log("Assistant switch handled", {
      userId: user.id,

      inboundMsgId,

      ...switchResult,
    });

    return;
  }

  /* Limite semanal do colaborador: 100 mensagens por semana neste canal. */
  const claimWeeklyMessage = ({ kind }) =>
    claimCollaboratorWeeklyMessage({
      organization,
      user,
      channel: "whatsapp",
      kind,
      sourceId: inboundMsgId,
    });

  /*
   * Um toque num botão de quiz (ou o texto de uma
   * opção) regista a resposta e envia o feedback.
   * Não passa pelo assistente. Só a primeira
   * resposta de cada contacto conta.
   */
  const questionResult = await handleQuestionReply({
    user,
    payload: evt.payload,
    inboundMsgId,
    contactId,
    organization,
    claimWeeklyMessage,
    sendText: (replyText) => reply(textBody(replyText)),
    resolveThread: ({ question, message }) =>
      resolveQuestionThread({ user, organization, question, message }),
  });

  if (questionResult.handled) {
    console.log("Question reply handled", {
      userId: user.id,

      inboundMsgId,

      ...questionResult,
    });

    return;
  }

  /*
   * Cada mensagem ao assistente conta 1 nas 100 da semana
   * neste canal. Acima do limite o assistente não é
   * chamado; só a primeira vez da semana recebe o aviso,
   * as seguintes ficam sem resposta até segunda-feira.
   */
  const weekly = await claimWeeklyMessage({ kind: "assistant" });

  if (!weekly.allowed) {
    if (weekly.notice) await reply(textBody(weekly.notice));

    console.log("Weekly message limit reached", {
      userId: user.id,

      inboundMsgId,

      notified: Boolean(weekly.notice),
    });

    return;
  }

  await answerWithAssistant({ user, organization, inbound, reply });
}
