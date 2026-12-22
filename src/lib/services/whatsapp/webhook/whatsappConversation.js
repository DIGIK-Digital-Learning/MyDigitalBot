import { getMessagesInThread } from "@/lib/repos/conversations/messages.repo";
import {
  createThread,
  getUserThreadForChannel,
  setThreadConversationId,
} from "@/lib/repos/conversations/threads.repo";
import { createConversation } from "@/lib/services/openai/openaiResponses.service";
import {
  buildConversationHistoryItems,
  normalizeId,
} from "@/lib/conversations/conversationItems";

/** Fio do contacto com o assistente, criado ou migrado se for preciso. */
export async function ensureWhatsappConversation({ user, assistantRow }) {
  const channel = "whatsapp";

  let thread = await getUserThreadForChannel({
    userId: user.id,

    assistantId: assistantRow.id,

    channel,
  });

  let conversationId = normalizeId(thread?.openai_conversation_id);

  /*
   * =========================================================
   * NEW THREAD
   * =========================================================
   */
  if (!thread) {
    const conversation = await createConversation({
      assistantId: assistantRow.id,

      organizationId: user.organization_id,

      userId: user.id,

      channel,

      scope: "user",
    });

    conversationId = normalizeId(conversation?.id);

    if (!conversationId) {
      throw new Error("OpenAI did not return a conversation ID");
    }

    thread = await createThread({
      userId: user.id,

      assistantId: assistantRow.id,

      /*
       * Legacy Assistants API field.
       *
       * New threads leave this NULL.
       */
      aiThreadId: null,

      /*
       * New Conversations API identifier.
       */
      openAiConversationId: conversationId,

      channel,

      scope: "user",

      externalConversationId: null,
    });

    console.log("Created new WhatsApp OpenAI Conversation", {
      userId: user.id,

      assistantId: assistantRow.id,

      dbThreadId: thread.id,

      conversationId,
    });
  } else if (!conversationId) {

  /*
   * =========================================================
   * LEGACY THREAD MIGRATION
   * =========================================================
   *
   * Existing DB row:
   *
   * ai_thread_id = thread_...
   * openai_conversation_id = NULL
   *
   * We preserve the old ID but stop using it.
   */
    const previousMessages = await getMessagesInThread(thread.id);

    const historyItems = buildConversationHistoryItems(previousMessages);

    const conversation = await createConversation(
      {
        assistantId: assistantRow.id,

        organizationId: user.organization_id,

        userId: user.id,

        channel,

        scope: "user",

        migratedFromDbThreadId: thread.id,
      },

      historyItems,
    );

    conversationId = normalizeId(conversation?.id);

    if (!conversationId) {
      throw new Error(
        `Could not migrate DB thread ${thread.id} to an OpenAI Conversation`,
      );
    }

    thread = await setThreadConversationId(thread.id, conversationId);

    console.log("Migrated legacy WhatsApp thread to OpenAI Conversation", {
      userId: user.id,

      assistantId: assistantRow.id,

      dbThreadId: thread.id,

      legacyAiThreadId: thread.ai_thread_id || null,

      conversationId,

      migratedMessages: historyItems.length,
    });
  }

  /*
   * Should never happen after the code above.
   */
  if (!conversationId) {
    throw new Error(
      `DB thread ${thread?.id ?? "unknown"} has no OpenAI Conversation ID`,
    );
  }

  return { thread, conversationId };
}
