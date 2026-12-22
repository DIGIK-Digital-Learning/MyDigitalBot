import { getMessagesInThread } from "@/lib/repos/conversations/messages.repo";
import {
  createThread,
  getUserThreadForChannel,
  setThreadConversationId,
} from "@/lib/repos/conversations/threads.repo";
import { createConversation } from "@/lib/services/openai/openaiResponses.service";
import { buildConversationHistoryItems } from "@/lib/conversations/conversationItems";
import { getAssistantFromUser } from "@/lib/services/whatsapp/webhook/whatsappAssistant";

/** Fio e conversa onde fica a resposta a uma pergunta, ou null se falhar. */
export async function resolveQuestionThread({
  user,
  organization,
  question,
  message,
}) {
  try {
    /*
     * A resposta fica com o assistente com que a pergunta foi
     * enviada, mesmo que o contacto tenha trocado entretanto.
     */
    const sentWithAssistantId = (user.assistant_ids || [])
      .map(Number)
      .includes(Number(message?.assistant_id))
      ? message.assistant_id
      : user.assistant_id;

    const assistant = await getAssistantFromUser(
      { ...user, assistant_id: sentWithAssistantId },
      organization,
    );

    if (!assistant) return null;

    let existingThread = await getUserThreadForChannel({
      userId: user.id,

      assistantId: assistant.id,

      channel: "whatsapp",
    });

    let conversationId = existingThread?.openai_conversation_id ?? null;
    if (question.kind === "open" && !conversationId) {
      try {
        const history = existingThread
          ? buildConversationHistoryItems(await getMessagesInThread(existingThread.id))
          : [];
        const conversation = await createConversation(
          {
            assistantId: assistant.id,
            organizationId: user.organization_id,
            userId: user.id,
            channel: "whatsapp",
            scope: "user",
          },
          history,
        );
        conversationId = conversation.id;
        existingThread = existingThread
          ? await setThreadConversationId(existingThread.id, conversationId)
          : await createThread({
              userId: user.id,
              assistantId: assistant.id,
              openAiConversationId: conversationId,
              channel: "whatsapp",
              scope: "user",
            });
      } catch (error) {
        console.warn("Falha ao preparar a conversa da pergunta", {
          userId: user.id,
          error: error.message,
        });
        conversationId = null;
      }
    }

    return {
      threadId: existingThread?.id ?? null,
      assistantId: assistant.id,
      assistant,
      conversationId,
    };
  } catch {
    return null;
  }
}
