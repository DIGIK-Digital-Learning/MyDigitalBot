import { createMessage } from "@/lib/repos/conversations/messages.repo";
import { getLatestUserThreadForChannel } from "@/lib/repos/conversations/threads.repo";
import { getOrganization } from "@/lib/repos/organizations/organizations.repo";
import {
  claimPendingOutreach,
  markPendingOutreachReplied,
  releasePendingOutreach,
} from "@/lib/repos/broadcast/pendingOutreach.repo";
import {
  createMessageChainDelivery,
  getValidatedMessageChainContext,
  updateMessageChainRecipientProgress,
} from "@/lib/repos/broadcast/messageChain.repo";
import { followUpBodies } from "@/lib/whatsapp/linkButton";
import { normalizeId } from "@/lib/conversations/conversationItems";
import { sendBirdMessage } from "@/lib/services/whatsapp/sendBirdMessage";

function safePayload(value) {
  if (!value) {
    return {};
  }

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

export async function handlePendingMessages({
  user,
  inboundMsgId,
  contactId,
  inboundIdentity,
  inboundText,
  pendingMessages,
  sentChannelId,
  inboundAlreadyRecorded = false,
}) {
  /*
   * A conversa do contacto, para a resposta e as mensagens entregues
   * aparecerem no histórico. Pode não existir ainda.
   */
  const thread = await getLatestUserThreadForChannel(
    user.id,
    "whatsapp",
  ).catch(() => null);

  if (!inboundAlreadyRecorded) {
    await createMessage({
      threadId: thread?.id ?? null,

      userId: user.id,

      organizationId: user.organization_id,

      assistantId: user.assistant_id ?? null,

      channel: "whatsapp",

      messageId: inboundMsgId,

      externalContactId: contactId,

      content: inboundText,

      role: "user",
    });
  }

  const organization = await getOrganization(user.organization_id);

  if (!organization) {
    console.warn("Organization not found while sending pending outreach");

    return;
  }

  const outgoingChannelId =
    normalizeId(organization.channel_id) || normalizeId(sentChannelId);

  for (const row of pendingMessages) {
    if (!(await claimPendingOutreach(row.id, inboundMsgId))) continue;
    const p = safePayload(row.payload);

    const hasImages = Array.isArray(p.imageUrls) && p.imageUrls.length > 0;

    const hasText = Boolean(String(p.message || "").trim());

    /*
     * Quiz em espera: a mensagem leva os botões
     * de resposta rápida.
     */
    const actions =
      Array.isArray(p.actions) && p.actions.length > 0 ? p.actions : null;

    if (!hasImages && !hasText) {
      console.warn("Skipping empty pending outreach", {
        pendingOutreachId: row.id,

        userId: user.id,
      });

      await markPendingOutreachReplied(row.id, inboundMsgId);

      continue;
    }

    /*
     * Os botões vão em `actions` também na mensagem de imagem: o Bird
     * entrega imagem, texto e botões numa só mensagem (verificado a
     * 15-09-2026).
     */
    const body = hasImages
      ? {
          type: "image",

          image: {
            images: p.imageUrls.map((u) => ({
              mediaUrl: u,
            })),

            ...(hasText
              ? {
                  text: p.message,
                }
              : {}),

            ...(actions ? { actions } : {}),
          },
        }
      : {
          type: "text",

          text: {
            text: p.message || "",

            ...(actions ? { actions } : {}),
          },
        };

    const sendRes = await sendBirdMessage({
      channelId: outgoingChannelId,

      contactId,

      phoneNumber: inboundIdentity?.phoneNumber || user.phone_number,

      whatsappBsuid: inboundIdentity?.whatsappBsuid || user.whatsapp_bsuid,

      body,
    });

    if (!sendRes.ok) {
      console.error("Failed to send pending outreach:", {
        pendingOutreachId: row.id,

        status: sendRes.status,

        data: sendRes.data,
      });

      await releasePendingOutreach(row.id);
      break;
    }

    const outboundId = sendRes.providerMessageId;

    /*
     * Balões à parte de uma mensagem com vários links: saem a seguir à
     * mensagem, um de cada vez. Um que falhe não impede os seguintes.
     */
    for (const followUpBody of followUpBodies(p.followUps)) {
      const followUpRes = await sendBirdMessage({
        channelId: outgoingChannelId,
        contactId,
        phoneNumber: inboundIdentity?.phoneNumber || user.phone_number,
        whatsappBsuid: inboundIdentity?.whatsappBsuid || user.whatsapp_bsuid,
        body: followUpBody,
      });

      if (!followUpRes.ok) {
        console.warn("Failed to send pending outreach follow-up", {
          pendingOutreachId: row.id,
          status: followUpRes.status,
          data: followUpRes.data,
        });
      }
    }

    const hasChainMetadata =
      row.message_chain_id &&
      row.message_chain_step_id &&
      row.message_chain_recipient_id &&
      row.message_chain_step_index;

    /*
     * Security:
     *
     * Validate the chain, step and recipient
     * against the user + organization before
     * persisting any chain metadata.
     */
    const chainContext = hasChainMetadata
      ? await getValidatedMessageChainContext({
          chainId: row.message_chain_id,

          chainStepId: row.message_chain_step_id,

          chainRecipientId: row.message_chain_recipient_id,

          stepIndex: Number(row.message_chain_step_index),

          userId: user.id,

          organizationId: user.organization_id,
        })
      : null;

    await createMessage({
      threadId: thread?.id ?? null,

      userId: user.id,

      organizationId: user.organization_id,

      assistantId: thread?.assistant_id ?? user.assistant_id ?? null,

      channel: "whatsapp",

      messageId: outboundId,

      externalContactId: contactId,

      content: p.message || "",

      role: "assistant",

      deliveryStatus: "accepted",

      questionId: p.questionId ?? null,

      messageChainId: chainContext?.chain.id || null,

      messageChainStepId: chainContext?.step.id || null,

      messageChainRecipientId: chainContext?.recipient.id || null,

      messageChainStepIndex: chainContext
        ? Number(row.message_chain_step_index)
        : null,
    });

    if (chainContext) {
      try {
        await createMessageChainDelivery({
          chainId: chainContext.chain.id,

          chainStepId: chainContext.step.id,

          chainRecipientId: chainContext.recipient.id,

          userId: user.id,

          stepIndex: Number(row.message_chain_step_index),

          providerMessageId: outboundId,

          status: "sent",

          sentAt: new Date().toISOString(),
        });

        await updateMessageChainRecipientProgress({
          chainId: chainContext.chain.id,

          chainRecipientId: chainContext.recipient.id,

          userId: user.id,

          currentStepIndex: Number(row.message_chain_step_index),

          status: "active",
        });

        console.log("Pending outreach chain step sent", {
          pendingOutreachId: row.id,

          chainId: row.message_chain_id,

          chainStepId: row.message_chain_step_id,

          chainRecipientId: row.message_chain_recipient_id,

          stepIndex: row.message_chain_step_index,

          providerMessageId: outboundId,
        });
      } catch (err) {
        console.error("Failed to update chain state for pending outreach", {
          pendingOutreachId: row.id,

          chainId: row.message_chain_id,

          stepIndex: row.message_chain_step_index,

          error: err?.message || String(err),
        });
      }
    }

    await markPendingOutreachReplied(row.id, inboundMsgId);
  }
}
