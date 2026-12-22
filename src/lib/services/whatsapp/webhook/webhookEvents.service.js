import crypto from "crypto";
import {
  markWebhookEventDone,
  markWebhookEventFailed,
  markWebhookEventProcessing,
  recordWebhookEvent,
} from "@/lib/repos/conversations/webhookEvents.repo";
import { handleWhatsappEvent } from "@/lib/services/whatsapp/webhook/handleWhatsappEvent";

/* Chave que identifica repetições do mesmo evento enviadas pelo Bird. */
function birdEventKey(evt, rawBody) {
  const payload = evt?.payload;

  if (evt?.event === "whatsapp.inbound" && payload?.id) {
    return `inbound:${payload.id}`;
  }

  if (
    evt?.event === "whatsapp.interaction" &&
    payload?.type === "read" &&
    payload?.messageId
  ) {
    return `read:${payload.messageId}`;
  }

  return `raw:${crypto.createHash("sha256").update(rawBody).digest("hex")}`;
}

/** Grava o evento. Numa repetição devolve `inserted: false`. */
export async function recordBirdEvent(evt, rawBody) {
  const eventKey = birdEventKey(evt, rawBody);

  const recorded = await recordWebhookEvent({
    eventKey,
    eventType: evt?.event,
    payload: evt,
  });

  return { ...recorded, eventKey };
}

/** Processa um evento já gravado e regista como correu. Nunca lança. */
export async function processBirdEvent(id, evt) {
  try {
    await markWebhookEventProcessing(id);
  } catch (err) {
    console.error("Falha ao marcar evento do Bird em processamento", err);
  }
  try {
    await handleWhatsappEvent(evt);
    try {
      await markWebhookEventDone(id);
    } catch (err) {
      console.error("Falha ao marcar evento do Bird como concluído", err);
    }
  } catch (err) {
    console.error("MessageBird webhook failed", {
      message: err?.message,

      status: err?.status,

      type: err?.type,

      request_id: err?.request_id,
    });
    try {
      await markWebhookEventFailed(id, err?.message);
    } catch (stateError) {
      console.error("Falha ao marcar evento do Bird como falhado", stateError);
    }
  }
}
