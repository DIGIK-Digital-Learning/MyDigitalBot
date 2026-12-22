/*
 * Leitura dos eventos que o Bird envia para o webhook: quem escreveu, por que
 * canal e o quê. Só transforma o evento, não fala com a base de dados.
 */
import { normalizeId } from "@/lib/conversations/conversationItems";
import { extractWhatsappQuickReply } from "@/lib/whatsapp/openingGate";

function normalizeUsername(value) {
  const str = normalizeId(value);

  return str ? str.toLowerCase() : null;
}

function normalizePhone(value) {
  const raw = normalizeId(value);

  if (!raw) {
    return null;
  }

  const digits = raw.replace(/\D/g, "");

  if (digits.length < 7) {
    return null;
  }

  return raw;
}

function getIdentifier(contact, key) {
  const cleanKey = String(key || "").toLowerCase();

  return (
    (contact?.identifiers || []).find(
      (x) => String(x?.identifierKey || "").toLowerCase() === cleanKey,
    )?.identifierValue || null
  );
}

function getPortfolioScopedBsuid(contact) {
  return (
    (contact?.identifiers || []).find((x) =>
      String(x?.identifierKey || "")
        .toLowerCase()
        .startsWith("whatsapp_"),
    )?.identifierValue || null
  );
}

export function extractWhatsappIdentity(payload) {
  const sender = payload?.sender || {};

  const senderContact = sender?.contact || {};

  const extra = payload?.meta?.extraInformation || {};

  const contactId =
    normalizeId(senderContact.id) || normalizeId(payload?.contact?.id) || null;

  const senderKey = String(
    senderContact.identifierKey || sender.identifierKey || "",
  ).toLowerCase();

  const senderValue =
    normalizeId(senderContact.identifierValue) ||
    normalizeId(sender.identifierValue) ||
    null;

  const phoneNumber =
    normalizePhone(extra.phoneNumber) ||
    normalizePhone(extra.phone_number) ||
    normalizePhone(getIdentifier(senderContact, "phonenumber")) ||
    (senderKey === "phonenumber" ? normalizePhone(senderValue) : null);

  const whatsappBsuid =
    normalizeId(extra.whatsappbsuid) ||
    normalizeId(extra.whatsappBsuid) ||
    normalizeId(getIdentifier(senderContact, "whatsappbsuid")) ||
    normalizeId(getPortfolioScopedBsuid(senderContact));

  const whatsappUsername =
    normalizeUsername(extra.whatsappusername) ||
    normalizeUsername(extra.whatsappUsername) ||
    normalizeUsername(getIdentifier(senderContact, "whatsappusername")) ||
    (senderKey === "whatsappusername" ? normalizeUsername(senderValue) : null);

  return {
    phoneNumber,
    whatsappBsuid,
    whatsappUsername,
    birdContactId: contactId,
  };
}

export function extractReadInteraction(evt) {
  const payload = evt?.payload || {};

  const isReadInteraction =
    evt?.service === "channels" &&
    evt?.event === "whatsapp.interaction" &&
    payload?.type === "read";

  if (!isReadInteraction) {
    return null;
  }

  return {
    messageId: normalizeId(payload.messageId),

    channelId: normalizeId(payload.channelId),

    readAt:
      normalizeId(payload.createdAt) ||
      normalizeId(payload.updatedAt) ||
      new Date().toISOString(),
  };
}

/**
 * Mensagem de texto ou toque num botão. Devolve null para tudo o resto
 * (imagens, áudios, outros eventos), que o bot não trata.
 */
export function extractInboundMessage(evt) {
  const isInbound =
    evt.service === "channels" && evt.event === "whatsapp.inbound";
  const isInboundText = isInbound && evt.payload?.body?.type === "text";
  const inboundReply = extractWhatsappQuickReply(evt.payload);

  if (!isInboundText && !(isInbound && inboundReply.isQuickReply)) {
    return null;
  }

  const identity = extractWhatsappIdentity(evt.payload);

  const text =
    inboundReply.isQuickReply && inboundReply.text
      ? inboundReply.text
      : evt.payload?.body?.text?.text ||
        evt.payload?.body?.text?.body ||
        (typeof evt.payload?.body?.text === "string"
          ? evt.payload.body.text
          : "");

  const sentChannelId =
    normalizeId(evt.payload?.channelId) ||
    normalizeId(evt.payload?.channel?.id) ||
    normalizeId(evt.payload?.receiver?.channel?.id);

  const inboundMsgId =
    normalizeId(evt.payload?.id) ||
    normalizeId(evt.payload?.messageId) ||
    normalizeId(evt.payload?.body?.id) ||
    normalizeId(evt.payload?.message?.id);

  return {
    inboundReply,
    identity,
    contactId: identity.birdContactId,
    text,

    /*
     * Só conta o que escreveu à mão, não o texto de um
     * botão em que tocou (#241).
     */
    typedText: isInboundText && !inboundReply.isQuickReply ? text : "",
    sentChannelId,
    inboundMsgId,
  };
}
