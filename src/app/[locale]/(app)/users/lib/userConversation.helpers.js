/* Contas das conversas de um utilizador (sem React nem pedidos). */

import { dateLocale } from "@/i18n/dateLocale";

/** Conversa da API → o formato da lista de conversas. */
export function normalizeThread(t) {
  return {
    id: t.id,
    conversationId: t.openai_conversation_id || null,
    legacyThreadId: t.ai_thread_id || null,
    assistantId: t.assistant_id ?? null,
    channel: t.channel ?? null,
    createdAt: t.created_at ?? null,
  };
}

/** Mensagem da API → o formato das bolhas, com o estado de entrega. */
export function normalizeMessage(m) {
  return {
    id: m.id,

    role: m.role || "assistant",

    createdAt: m.created_at ?? m.createdAt ?? null,

    text: extractText(m),

    channel: m.channel ?? null,

    messageId: m.message_id ?? m.messageId ?? null,

    deliveryStatus: m.delivery_status ?? m.deliveryStatus ?? null,

    deliveredAt: m.delivered_at ?? m.deliveredAt ?? null,

    readAt: m.read_at ?? m.readAt ?? null,

    failedAt: m.failed_at ?? m.failedAt ?? null,
  };
}

export function extractText(m) {
  if (m?.content) return String(m.content);
  if (typeof m?.text === "string") return m.text;

  if (typeof m?.content === "string") return m.content;

  if (Array.isArray(m?.content)) {
    const firstText =
      m.content.find((c) => typeof c === "string") ||
      m.content.find((c) => c?.type === "text" && (c.text?.value || c.text));

    if (typeof firstText === "string") return firstText;
    if (firstText?.text?.value) return firstText.text.value;
    if (firstText?.text) return firstText.text;
  }

  return "";
}

export function shortId(id) {
  if (!id) return "";

  const s = String(id);

  if (s.length <= 14) return s;

  return `${s.slice(0, 8)}…${s.slice(-4)}`;
}

export function formatWhen(iso, locale) {
  if (!iso) return "—";

  try {
    const d = new Date(iso);

    if (Number.isNaN(d.getTime())) return iso;

    return d.toLocaleString(dateLocale(locale), {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function isOutgoingMessage(message) {
  return message?.role === "assistant" || message?.role === "system";
}

export function getReceiptState(message) {
  if (!message) return null;

  if (message.channel !== "whatsapp") {
    return null;
  }

  if (!isOutgoingMessage(message)) {
    return null;
  }

  const status = String(message.deliveryStatus || "").toLowerCase();

  if (
    message.failedAt ||
    status === "failed" ||
    status === "delivery_failed" ||
    status === "sending_failed"
  ) {
    return "failed";
  }

  if (message.readAt || status === "read") {
    return "read";
  }

  if (message.deliveredAt || status === "delivered") {
    return "delivered";
  }

  if (
    status === "accepted" ||
    status === "sent" ||
    status === "processing" ||
    status === "sending" ||
    status === "pending"
  ) {
    return "sent";
  }

  if (message.messageId) {
    return "sent";
  }

  return null;
}
