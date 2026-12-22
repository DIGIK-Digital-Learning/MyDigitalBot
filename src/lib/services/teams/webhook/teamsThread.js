import { getMessagesInThread } from "@/lib/repos/conversations/messages.repo";
import {
  createThread,
  setThreadConversationId,
} from "@/lib/repos/conversations/threads.repo";
import { createConversation } from "@/lib/services/openai/openaiResponses.service";
import {
  buildConversationHistoryItems,
  normalizeId,
} from "@/lib/conversations/conversationItems";

/** O fio tem de ser do assistente escolhido e, num grupo, um fio de grupo. */
export function assertTeamsThread(thread, { assistant, scope, label = "Thread" }) {
  if (Number(thread.assistant_id) !== Number(assistant.id)) {
    const error = new Error(
      `${label} does not belong to the selected assistant`,
    );

    error.status = 403;

    throw error;
  }

  if (scope === "group" && thread.scope && thread.scope !== "group") {
    const error = new Error(
      "Teams group conversation resolved to a non-group thread",
    );

    error.status = 409;

    throw error;
  }
}

/** Conversa da OpenAI do fio: a que já tem, uma nova ou a migrada do antigo. */
export async function ensureTeamsConversation({
  thread,
  userId,
  assistant,
  organizationId,
  channel,
  scope,
  externalConversationId,
  initialItems = [],
}) {
  let currentThread = thread;

  let conversationId = normalizeId(currentThread?.openai_conversation_id);

  /*
   * =========================================================
   * BRAND NEW THREAD
   * =========================================================
   */
  if (!currentThread) {
    const conversation = await createConversation(
      {
        assistantId: assistant.id,

        organizationId,

        userId,

        channel,

        scope,

        externalConversationId,
      },

      initialItems,
    );

    conversationId = normalizeId(conversation?.id);

    if (!conversationId) {
      throw new Error("OpenAI did not return a Conversation ID");
    }

    currentThread = await createThread({
      userId,

      assistantId: assistant.id,

      /*
       * Legacy Assistants API field.
       */
      aiThreadId: null,

      /*
       * New Responses/Conversations field.
       */
      openAiConversationId: conversationId,

      channel,

      scope,

      externalConversationId,
    });

    return {
      thread: currentThread,

      conversationId,
    };
  }

  /*
   * =========================================================
   * ALREADY MIGRATED
   * =========================================================
   */
  if (conversationId) {
    return {
      thread: currentThread,

      conversationId,
    };
  }

  /*
   * =========================================================
   * LEGACY ASSISTANTS API THREAD
   * =========================================================
   *
   * ai_thread_id = thread_...
   * openai_conversation_id = NULL
   */
  const previousMessages = await getMessagesInThread(currentThread.id);

  const historyItems = buildConversationHistoryItems(previousMessages);

  const conversation = await createConversation(
    {
      assistantId: assistant.id,

      organizationId,

      userId,

      channel,

      scope,

      externalConversationId,

      migratedFromDbThreadId: currentThread.id,
    },

    historyItems,
  );

  conversationId = normalizeId(conversation?.id);

  if (!conversationId) {
    throw new Error(
      `Could not migrate Teams thread ${currentThread.id} to an OpenAI Conversation`,
    );
  }

  currentThread = await setThreadConversationId(
    currentThread.id,
    conversationId,
  );

  console.log("[TEAMS] Migrated legacy thread to Conversation", {
    dbThreadId: currentThread.id,

    legacyAiThreadId: currentThread.ai_thread_id ?? null,

    conversationId,

    migratedMessages: historyItems.length,
  });

  return {
    thread: currentThread,

    conversationId,
  };
}
