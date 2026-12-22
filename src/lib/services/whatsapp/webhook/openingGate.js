import { getAllPendingOutreachByUser } from "@/lib/repos/broadcast/pendingOutreach.repo";
import {
  acceptWhatsappOpeningGate,
  getWhatsappOpeningGate,
} from "@/lib/repos/broadcast/whatsappOpeningGate.repo";
import { createMessage } from "@/lib/repos/conversations/messages.repo";
import { getLatestUserThreadForChannel } from "@/lib/repos/conversations/threads.repo";
import {
  findPendingOpeningGate,
  isReplyToOpeningGate,
} from "@/lib/whatsapp/openingGate";
import { handlePendingMessages } from "@/lib/services/whatsapp/webhook/pendingMessages";

async function recordInboundDuringOpeningGate({
  user,
  inboundMsgId,
  contactId,
  inboundText,
}) {
  const thread = await getLatestUserThreadForChannel(
    user.id,
    "whatsapp",
  ).catch(() => null);

  await createMessage({
    threadId: thread?.id ?? null,
    userId: user.id,
    organizationId: user.organization_id,
    assistantId: thread?.assistant_id ?? user.assistant_id ?? null,
    channel: "whatsapp",
    messageId: inboundMsgId,
    externalContactId: contactId,
    content: inboundText,
    role: "user",
  });
}

/**
 * Mensagens à espera deste contacto. Com um template de abertura por
 * responder, só o toque no botão certo as liberta. Devolve true quando a
 * mensagem recebida fica tratada aqui e não segue para o assistente.
 */
export async function handlePendingOutreach({ user, inbound }) {
  const { inboundReply, identity, contactId, text, inboundMsgId, sentChannelId } =
    inbound;

  let pendingMessages = await getAllPendingOutreachByUser(user.id);
  const persistedOpeningGate = await getWhatsappOpeningGate({
    orgId: user.organization_id,
    userId: user.id,
  });
  const legacyOpeningGate = persistedOpeningGate
    ? null
    : findPendingOpeningGate(pendingMessages);
  const legacyReplyGate =
    !persistedOpeningGate &&
    inboundReply.isQuickReply &&
    inboundReply.replyToMessageId
      ? pendingMessages.find(
          (row) =>
            String(row.template_message_id || "") ===
            inboundReply.replyToMessageId,
        ) || null
      : null;
  const activeOpeningGate =
    persistedOpeningGate &&
    ["sending", "pending"].includes(persistedOpeningGate.status) &&
    Date.parse(persistedOpeningGate.expires_at) > Date.now()
      ? persistedOpeningGate
      : legacyReplyGate || legacyOpeningGate;

  if (activeOpeningGate) {
    const openingGateQueueRow = persistedOpeningGate?.pending_outreach_id
      ? pendingMessages.find(
          (row) =>
            String(row.id) ===
            String(persistedOpeningGate.pending_outreach_id),
        )
      : persistedOpeningGate
        ? null
        : legacyReplyGate || findPendingOpeningGate(pendingMessages);
    const gateForReply = {
      ...activeOpeningGate,
      template_message_id:
        activeOpeningGate.template_message_id ||
        openingGateQueueRow?.template_message_id ||
        null,
    };

    if (!isReplyToOpeningGate(inboundReply, gateForReply)) {
      await recordInboundDuringOpeningGate({
        user,
        inboundMsgId,
        contactId,
        inboundText: text,
      });
      console.log("WhatsApp opening gate is waiting for its Quick Reply", {
        userId: user.id,
        templateMessageId: gateForReply.template_message_id,
        inboundMsgId,
      });
      return true;
    }

    if (persistedOpeningGate) {
      await recordInboundDuringOpeningGate({
        user,
        inboundMsgId,
        contactId,
        inboundText: text,
      });

      const acceptedGate = await acceptWhatsappOpeningGate({
        orgId: user.organization_id,
        userId: user.id,
        templateMessageId: gateForReply.template_message_id,
        replyMessageId: inboundMsgId,
      });

      if (!acceptedGate) {
        console.log("WhatsApp opening Quick Reply was already handled", {
          userId: user.id,
          templateMessageId: gateForReply.template_message_id,
          inboundMsgId,
        });
        return true;
      }
    }

    // Inclui os envios que entraram na fila durante a aceitação do botão.
    pendingMessages = await getAllPendingOutreachByUser(user.id);

    if (Array.isArray(pendingMessages) && pendingMessages.length > 0) {
      await handlePendingMessages({
        user,
        inboundMsgId,
        contactId,
        inboundIdentity: identity,
        inboundText: text,
        pendingMessages,
        sentChannelId,
        inboundAlreadyRecorded: Boolean(persistedOpeningGate),
      });
    } else if (!persistedOpeningGate) {
      await recordInboundDuringOpeningGate({
        user,
        inboundMsgId,
        contactId,
        inboundText: text,
      });
    }

    return true;
  }

  if (Array.isArray(pendingMessages) && pendingMessages.length > 0) {
    await handlePendingMessages({
      user,

      inboundMsgId,

      contactId,

      inboundIdentity: identity,

      inboundText: text,

      pendingMessages,

      sentChannelId,
    });

    return true;
  }

  return false;
}
