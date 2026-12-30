import { getOldSequencesSwitch } from "@/lib/repos/organizations/organizationMessagingFeature.repo";
import {
  completeMessageChainRecipient,
  createMessageChainDelivery,
  getMessageChainById,
  getMessageChainDelivery,
  getMessageChainRecipientById,
  getMessageChainStep,
  getValidatedMessageChainContext,
  markMessageChainDeliveryRead,
} from "@/lib/repos/broadcast/messageChain.repo";
import { getMessageById } from "@/lib/repos/conversations/messages.repo";
import { throwHttpError } from "@/lib/http/httpErrors";
import { getOrgLimits } from "@/lib/services/plans/planLimits";
import { sendReadChainStep } from "./sendReadChainStep";

function getDelayAfterPreviousReadMinutes(stepPayload) {
  const raw =
    stepPayload?.delayAfterPreviousReadMinutes ??
    stepPayload?.delayAfterReadMinutes ??
    0;

  const value = Number(raw);

  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }

  return Math.floor(value);
}

/*
 * As sequências estão sempre disponíveis (#356). As que ficaram a meio porque
 * a organização desligou o antigo interruptor continuam paradas: sem isto,
 * bastava alguém ler uma mensagem antiga para sair a seguinte, meses depois.
 */
async function wasStoppedByOldSwitch(chain) {
  const old = await getOldSequencesSwitch(chain.organization_id);

  return (
    old?.read_chains_enabled === false &&
    new Date(chain.created_at) <= new Date(old.updated_at)
  );
}

export async function processReadChainAfterRead(message) {
  if (!message?.message_chain_id) {
    return {
      ok: true,
      skipped: true,
      reason: "Message is not part of a read chain.",
    };
  }

  if (
    !message.message_chain_recipient_id ||
    !message.message_chain_step_id ||
    !message.message_chain_step_index
  ) {
    return {
      ok: false,
      skipped: true,
      reason: "Message is missing chain recipient or step metadata.",
    };
  }

  const chain = await getMessageChainById(message.message_chain_id);

  if (!chain || chain.status !== "active") {
    return {
      ok: true,
      skipped: true,
      reason: "Chain is not active.",
    };
  }

  if (await wasStoppedByOldSwitch(chain)) {
    return {
      ok: true,
      skipped: true,
      reason: "Chain was stopped before sequences became always available.",
    };
  }

  const chainRecipient = await getMessageChainRecipientById(
    message.message_chain_recipient_id,
  );

  if (!chainRecipient || chainRecipient.status !== "active") {
    return {
      ok: true,
      skipped: true,
      reason: "Chain recipient is not active.",
    };
  }

  const currentStepIndex = Number(message.message_chain_step_index);
  const context = await getValidatedMessageChainContext({
    chainId: message.message_chain_id,
    chainStepId: message.message_chain_step_id,
    chainRecipientId: message.message_chain_recipient_id,
    stepIndex: currentStepIndex,
    userId: message.user_id,
    organizationId: message.organization_id,
  });

  if (!context) {
    return {
      ok: false,
      skipped: true,
      reason: "Message chain metadata does not match its organization and user.",
    };
  }

  const nextStepIndex = currentStepIndex + 1;

  await markMessageChainDeliveryRead({
    chainId: chain.id,
    chainRecipientId: message.message_chain_recipient_id,
    stepIndex: currentStepIndex,
    readAt: message.read_at || new Date(),
  });

  const nextStep = await getMessageChainStep({
    chainId: message.message_chain_id,
    stepIndex: nextStepIndex,
  });

  if (!nextStep) {
    await completeMessageChainRecipient({
      chainId: chain.id,
      chainRecipientId: message.message_chain_recipient_id,
      userId: message.user_id,
      reason: "All chain steps completed.",
    });

    return {
      ok: true,
      completed: true,
      nextStepSent: false,
    };
  }

  const existingNextDelivery = await getMessageChainDelivery({
    chainRecipientId: message.message_chain_recipient_id,
    stepIndex: nextStepIndex,
  });

  if (existingNextDelivery) {
    return {
      ok: true,
      skipped: true,
      reason: "Next step was already created, scheduled, or sent.",
      nextStepIndex,
      existingStatus: existingNextDelivery.status,
    };
  }

  /*
   * A Demo terminou (#209): a leitura fica registada, mas a corrente não
   * avança para o passo seguinte.
   */
  const { expired } = await getOrgLimits(message.organization_id);

  if (expired) {
    return {
      ok: true,
      skipped: true,
      reason: "Organization plan has expired.",
      nextStepIndex,
    };
  }

  const delayMinutes = getDelayAfterPreviousReadMinutes(nextStep.payload);

  if (delayMinutes > 0) {
    const dueAt = new Date(Date.now() + delayMinutes * 60 * 1000);

    const scheduledDelivery = await createMessageChainDelivery({
      chainId: chain.id,
      chainStepId: nextStep.id,
      chainRecipientId: chainRecipient.id,
      userId: chainRecipient.user_id,
      messageDbId: null,
      providerMessageId: null,
      stepIndex: nextStepIndex,
      status: "scheduled",
      sentAt: null,
      readAt: null,
      failedAt: null,
      dueAt,
      errorMessage: null,
    });

    return {
      ok: true,
      completed: false,
      scheduled: true,
      nextStepSent: false,
      nextStepIndex,
      delayMinutes,
      dueAt: dueAt.toISOString(),
      delivery: scheduledDelivery,
    };
  }

  const sendResult = await sendReadChainStep({
    chain,
    chainRecipient,
    chainStep: nextStep,
    stepIndex: nextStepIndex,
  });

  return {
    ok: sendResult.ok,
    completed: false,
    nextStepSent: sendResult.sent,
    nextStepIndex,
    sendResult,
  };
}

/**
 * Processar à mão a leitura de uma mensagem (api/broadcast/read-chain/
 * process-read): a mensagem tem de existir, ser de uma corrente e já estar
 * lida. Devolve o resumo que a route responde.
 */
export async function processReadChainForMessageId(messageDbId) {
  const message = await getMessageById(messageDbId);

  if (!message) {
    throwHttpError("Message not found", 404);
  }

  if (!message.message_chain_id) {
    throwHttpError("Message is not part of a read chain", 400);
  }

  if (!message.read_at) {
    throwHttpError(
      "Message is not marked as read yet. Use sync-read-receipts first or wait for Bird/prod webhook.",
      400,
    );
  }

  const result = await processReadChainAfterRead(message);

  return {
    ok: true,
    messageDbId,
    chainId: message.message_chain_id,
    stepIndex: message.message_chain_step_index,
    result,
  };
}
