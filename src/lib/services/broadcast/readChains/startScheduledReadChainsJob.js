/**
 * Arrancar as correntes de leitura agendadas que já chegaram à hora.
 *
 * Trabalho do cron api/cron/read-chains: a route confirma o CRON_SECRET e lê os
 * parâmetros; aqui fica o trabalho, que devolve o resumo da execução.
 * Veio da route sem mudar regras.
 */
import {
  claimDueScheduledMessageChains,
  getMessageChainDelivery,
  getMessageChainRecipientsByChainId,
  getMessageChainStep,
  markMessageChainActive,
  markMessageChainFailed,
} from "@/lib/repos/broadcast/messageChain.repo";
import { sendReadChainStep } from "@/lib/services/broadcast/readChains/sendReadChainStep";
import { refundChainSend } from "@/lib/repos/plans/adminDailySends.repo";
import { dailySendsDayStart } from "@/lib/plans/dailySends";
import { getExpiredOrganizationIds } from "@/lib/services/plans/planLimits";

/*
 * A corrente falhou logo na 1.ª mensagem e já não continua: nenhuma mensagem
 * dela conta como envio (#188). Se foi criada hoje, os envios voltam ao
 * limite do dia; criada noutro dia, já não.
 */
async function refundFailedChain(chainId) {
  try {
    await refundChainSend(chainId, dailySendsDayStart());
  } catch (error) {
    console.warn("[cron/read-chains] Failed to refund daily sends", {
      chainId,
      message: error?.message || String(error),
    });
  }
}

/** Arranca até `limit` correntes agendadas: envia o 1.º passo a cada destinatário. */
export async function startDueScheduledReadChains({ limit }) {
  /* A Demo terminou (#209): as correntes dessas empresas ficam à espera. */
  const chains = await claimDueScheduledMessageChains({
    limit,
    excludeOrganizationIds: await getExpiredOrganizationIds(),
  });

  const chainResults = [];

  for (const chain of chains) {
    const result = {
      chainId: chain.id,
      scheduledFor: chain.scheduled_for,
      ok: 0,
      failed: 0,
      skipped: 0,
      waitingForReply: 0,
      results: [],
      error: null,
    };

    try {
      const firstStep = await getMessageChainStep({
        chainId: chain.id,
        stepIndex: 1,
      });

      if (!firstStep) {
        throw new Error("Could not find step 1 for scheduled read chain.");
      }

      if (String(firstStep.chain_id) !== String(chain.id)) {
        throw new Error("Chain step does not belong to chain.");
      }

      const recipients = await getMessageChainRecipientsByChainId(chain.id);

      if (!recipients.length) {
        throw new Error("Scheduled read chain has no recipients");
      }

      for (const chainRecipient of recipients) {
        try {
          if (String(chainRecipient.chain_id) !== String(chain.id)) {
            throw new Error("Chain recipient does not belong to chain.");
          }

          if (chainRecipient.status !== "active") {
            result.skipped += 1;

            result.results.push({
              userId: chainRecipient.user_id,
              ok: true,
              skipped: true,
              reason: "Chain recipient is not active.",
            });

            continue;
          }

          const existingDelivery = await getMessageChainDelivery({
            chainRecipientId: chainRecipient.id,
            stepIndex: 1,
          });

          if (existingDelivery) {
            result.skipped += 1;

            result.results.push({
              userId: chainRecipient.user_id,
              ok: true,
              skipped: true,
              reason: "Step 1 delivery already exists.",
            });

            continue;
          }

          const sendResult = await sendReadChainStep({
            chain,
            chainRecipient,
            chainStep: firstStep,
            stepIndex: 1,
          });

          if (sendResult.ok) {
            result.ok += 1;
          } else {
            result.failed += 1;
          }

          if (sendResult.waitingForReply) {
            result.waitingForReply += 1;
          }

          result.results.push({
            userId: chainRecipient.user_id,
            ok: Boolean(sendResult.ok),
            sent: Boolean(sendResult.sent),
            waitingForReply: Boolean(sendResult.waitingForReply),
            kind: sendResult.kind || null,
            error: sendResult.error || null,
            warning: sendResult.warning || null,
          });
        } catch (recipientError) {
          result.failed += 1;

          result.results.push({
            userId: chainRecipient.user_id,
            ok: false,
            sent: false,
            waitingForReply: false,
            kind: "error",
            error:
              recipientError.message ||
              "Failed to process scheduled chain recipient.",
          });
        }
      }

      if (result.ok > 0 || result.waitingForReply > 0 || result.skipped > 0) {
        await markMessageChainActive(chain.id);
      } else {
        await markMessageChainFailed({
          chainId: chain.id,
          errorMessage:
            result.results[0]?.error ||
            "Scheduled read chain failed for all recipients",
        });
        await refundFailedChain(chain.id);
      }
    } catch (chainError) {
      result.error =
        chainError.message || "Failed to process scheduled read chain.";

      await markMessageChainFailed({
        chainId: chain.id,
        errorMessage: result.error,
      });
      await refundFailedChain(chain.id);
    }

    chainResults.push(result);
  }

  const started = chainResults.filter(
    (result) =>
      result.ok > 0 || result.waitingForReply > 0 || result.skipped > 0,
  ).length;

  const failed = chainResults.filter(
    (result) => result.error || result.failed > 0,
  ).length;

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    claimed: chains.length,
    started,
    failed,
    results: chainResults,
  };
}
