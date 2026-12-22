import { getOrganizationByChannelId } from "@/lib/repos/organizations/organizations.repo";
import { markMessageReadByProviderId } from "@/lib/repos/conversations/messages.repo";
import { processReadChainAfterRead } from "@/lib/services/broadcast/readChains/processReadChainAfterRead";

export async function handleReadInteraction(readInteraction) {
  if (!readInteraction.messageId) {
    console.warn("Read interaction missing messageId", {
      channelId: readInteraction.channelId,
    });

    return;
  }

  /*
   * Require channelId so we can scope this
   * receipt to an organization.
   */
  if (!readInteraction.channelId) {
    console.warn("Read interaction missing channelId", {
      messageId: readInteraction.messageId,
    });

    return;
  }

  let organization;

  try {
    organization = await getOrganizationByChannelId(readInteraction.channelId);
  } catch (err) {
    console.error("Could not resolve read interaction organization", {
      channelId: readInteraction.channelId,

      messageId: readInteraction.messageId,

      message: err?.message || String(err),
    });

    throw new Error("Could not resolve read receipt organization");
  }

  if (!organization) {
    console.warn("Read interaction channel has no organization", {
      channelId: readInteraction.channelId,

      messageId: readInteraction.messageId,
    });

    return;
  }

  const updated = await markMessageReadByProviderId(
    readInteraction.messageId,
    readInteraction.readAt,
    organization.id,
  );

  if (!updated) {
    console.warn("Read interaction message not found locally", {
      messageId: readInteraction.messageId,

      channelId: readInteraction.channelId,

      organizationId: organization.id,

      readAt: readInteraction.readAt,
    });

    return;
  }

  if (Number(updated.organization_id) !== Number(organization.id)) {
    throw new Error(
      "Read receipt message does not belong to channel organization",
    );
  }

  if (!updated.message_chain_id) {
    return;
  }

  try {
    const chainResult = await processReadChainAfterRead(updated);

    console.log("Read chain processed after read interaction", {
      messageId: readInteraction.messageId,

      messageDbId: updated.id,

      chainId: updated.message_chain_id,

      stepIndex: updated.message_chain_step_index,

      result: chainResult,
    });
  } catch (err) {
    console.error("Failed to process read chain after read interaction", {
      messageId: readInteraction.messageId,

      messageDbId: updated.id,

      chainId: updated.message_chain_id,

      stepIndex: updated.message_chain_step_index,

      error: err?.message || String(err),
    });
  }
}
