import { getRecentQuestionMessagesForUser } from "@/lib/repos/conversations/messages.repo";
import { handleQuestionReply } from "@/lib/services/questions/handleQuestionReply";
import { extractTeamsReply } from "@/lib/teams/questionCard";
import { sendReply } from "@/lib/teams/sendReply";

export async function handleTeamsQuestionReply({
  activity,
  user,
  org,
  assistant,
  thread,
  conversationId,
  claimWeeklyMessage,
}) {
  const reply = extractTeamsReply(activity);

  /*
   * A card tap should carry the card's id in
   * replyToId; if not, use the latest question
   * sent to this user on Teams.
   */
  if (reply.isTap && !reply.replyToMessageId) {
    const [latest] = await getRecentQuestionMessagesForUser(
      user.id,
      1,
      "teams",
    );

    reply.replyToMessageId = latest?.message_id ?? null;
  }

  return handleQuestionReply({
    user,

    reply,

    channel: "teams",

    inboundMsgId: activity?.id ?? null,

    contactId: activity?.from?.id ?? null,

    organization: org,

    claimWeeklyMessage,

    sendText: async (text) => {
      const sent = await sendReply(activity, text);

      return { ...sent, providerMessageId: sent?.id ?? null };
    },

    resolveThread: async () => ({
      threadId: thread.id,

      assistantId: assistant.id,

      assistant,

      conversationId,
    }),
  });
}
