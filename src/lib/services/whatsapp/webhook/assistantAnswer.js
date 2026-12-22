import { createMessage } from "@/lib/repos/conversations/messages.repo";
import { generateAssistantResponse } from "@/lib/services/openai/openaiResponses.service";
import { recordSystemAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { botLocale } from "@/lib/bot/botLanguage";
import { getAssistantFromUser } from "@/lib/services/whatsapp/webhook/whatsappAssistant";
import { ensureWhatsappConversation } from "@/lib/services/whatsapp/webhook/whatsappConversation";

/**
 * Passa a mensagem ao assistente do contacto e envia a resposta.
 * `reply` envia um corpo do Bird a quem escreveu.
 */
export async function answerWithAssistant({
  user,
  organization,
  inbound,
  reply,
}) {
  const { contactId, text, inboundMsgId } = inbound;

  /* A linha do assistente no Supabase é a configuração usada nas Responses. */
  const assistantRow = await getAssistantFromUser(user, organization);

  if (!assistantRow) {
    console.warn("No assistants found for organization", organization.id);

    return;
  }

  const channel = "whatsapp";

  const { thread, conversationId } = await ensureWhatsappConversation({
    user,
    assistantRow,
  });

  /*
   * IMPORTANT:
   *
   * Save the incoming message AFTER legacy
   * history migration.
   *
   * Otherwise the current message would be
   * added to initial Conversation history
   * and then sent again as the new Response
   * input.
   */
  await createMessage({
    threadId: thread.id,

    userId: user.id,

    organizationId: user.organization_id,

    assistantId: assistantRow.id,

    channel,

    messageId: inboundMsgId,

    externalContactId: contactId,

    content: text,

    role: "user",
  });

  await recordSystemAuditEvent(user.organization_id, {
    action: AUDIT_ACTIONS.MESSAGE_RECEIVED,
    entityType: "user",
    entityId: user.id,
    entityLabel: user.name,
    details: { channel },
  });

  /*
   * =========================================================
   * RESPONSES API
   * =========================================================
   *
   * Removed:
   *
   * assistant.open_ai_id
   * createOAiThread()
   * sendMessageToAi()
   * beta.threads
   * Runs
   * polling
   */
  const aiResponse = await generateAssistantResponse({
    assistant: assistantRow,

    conversationId,

    message: text,

    locale: botLocale({ organization, user }),
  });

  const aiText = String(aiResponse?.aiResponse || "").trim();

  if (!aiText) {
    throw new Error("OpenAI returned an empty assistant response");
  }

  /*
   * Send AI response through Bird.
   */
  let outboundId = null;

  const sendRes = await reply({
    type: "text",

    text: {
      text: aiText,
    },
  });

  if (!sendRes.ok) {
    console.error("Failed to send assistant message:", sendRes.data);
  } else {
    outboundId = sendRes.providerMessageId;
  }

  /*
   * Save Assistant response locally.
   */
  await createMessage({
    threadId: thread.id,

    userId: user.id,

    organizationId: user.organization_id,

    assistantId: assistantRow.id,

    channel,

    messageId: outboundId,

    externalContactId: contactId,

    content: aiText,

    role: "assistant",

    deliveryStatus: sendRes.ok ? "accepted" : "failed",

    failedAt: sendRes.ok ? null : new Date().toISOString(),
  });
}
