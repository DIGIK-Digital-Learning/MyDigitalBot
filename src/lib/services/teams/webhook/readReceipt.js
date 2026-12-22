import { markTeamsMessagesReadUpTo } from "@/lib/repos/conversations/messages.repo";
import { getOrganizationByTeamsTenantId } from "@/lib/repos/organizations/organizations.repo";
import { processReadChainAfterRead } from "@/lib/services/broadcast/readChains/processReadChainAfterRead";
import {
  getAadObjectId,
  getConversationType,
  getTenantId,
} from "@/lib/teams/activity";
import { getTeamsUserForOrganization } from "@/lib/services/teams/webhook/teamsUser";

/*
 * Read receipts only exist in personal chats, and only
 * reach the bot when the user has them turned on.
 */
export async function handleReadReceipt(activity) {
  if (getConversationType(activity) !== "personal") return;

  const org = await getOrganizationByTeamsTenantId(getTenantId(activity));

  if (!org) return;

  const user = await getTeamsUserForOrganization({
    aadObjectId: getAadObjectId(activity),

    organizationId: org.id,
  });

  if (!user) return;

  const readMessages = await markTeamsMessagesReadUpTo({
    userId: user.id,

    lastReadMessageId: activity?.value?.lastReadMessageId ?? null,
  });

  /*
   * A chain step that was just read sends the next
   * step, same as a WhatsApp read status.
   */
  for (const message of readMessages) {
    if (!message.message_chain_id) continue;

    try {
      await processReadChainAfterRead(message);
    } catch (error) {
      console.error("[TEAMS] Read chain step failed", {
        messageId: message.id,

        error: error?.message || String(error),
      });
    }
  }
}
