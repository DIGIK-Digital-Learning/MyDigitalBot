/**
 * Criar uma corrente de leitura (sequência de mensagens): cada passo sai
 * quando o anterior é lido. Valida destinatários e passos, aplica as regras
 * do plano (#187 passos e conteúdo, #188 envios por dia, #189 links, #209
 * Demo, #301 canal) e envia já o 1.º passo, ou deixa-a agendada.
 *
 * Veio de api/broadcast/read-chain/route.js sem mudar regras. As recusas
 * saem com throwHttpResponse, com o mesmo corpo e status de sempre.
 */
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { assertUsersBelongToOrg } from "@/lib/auth/guards";
import { throwHttpResponse } from "@/lib/http/httpErrors";
import { dailySendsDayStart } from "@/lib/plans/dailySends";
import {
  createMessageChain,
  createMessageChainRecipients,
  createMessageChainSteps,
} from "@/lib/repos/broadcast/messageChain.repo";
import { isReadChainsEnabled } from "@/lib/repos/organizations/organizationMessagingFeature.repo";
import {
  refundChainStepSends,
  setAdminDailySendSource,
} from "@/lib/repos/plans/adminDailySends.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import {
  attachChainStepQuestions,
  parseChainStepQuestions,
} from "@/lib/services/broadcast/readChains/chainStepQuestions";
import { sendReadChainStep } from "@/lib/services/broadcast/readChains/sendReadChainStep";
import { channelBlock } from "@/lib/services/broadcast/whatsappChannel";
import { whatsappFilesProblem } from "@/lib/services/broadcast/whatsappFiles";
import {
  checkMessageContent,
  claimDailySend,
  planExpiredBody,
  releaseDailySend,
  saveTrackedLinksWithinPlan,
} from "@/lib/services/plans/planLimits";

function normalizeRecipient(raw) {
  if (!raw || typeof raw !== "object") return null;

  const userId = raw.userId ?? raw.id ?? null;

  if (!userId) return null;

  return {
    userId,
  };
}

/*
 * Cada passo é uma mensagem livre, um quiz ou uma pergunta aberta. Quando a
 * janela de 24h está fechada, o envio usa o template de abertura da
 * organização de forma implícita.
 */
function normalizeSteps(steps) {
  if (!Array.isArray(steps)) return [];

  return steps.map((step) => ({
    message: step?.message || "",
    files: Array.isArray(step?.files) ? step.files : [],
    imageUrls: Array.isArray(step?.imageUrls) ? step.imageUrls : [],
    trackedLinks: Array.isArray(step?.trackedLinks) ? step.trackedLinks : [],
    question: step?.question ?? null,
    delayAfterPreviousReadMinutes: normalizeDelayMinutes(
      step?.delayAfterPreviousReadMinutes,
    ),
  }));
}

function stepHasFreeformContent(step) {
  return (
    Boolean(step?.question) ||
    String(step?.message || "").trim().length > 0 ||
    (Array.isArray(step?.files) && step.files.length > 0) ||
    (Array.isArray(step?.imageUrls) && step.imageUrls.length > 0)
  );
}

function parseScheduledFor(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error("scheduledFor must be a valid date.");
  }

  return date.toISOString();
}

function normalizeDelayMinutes(value) {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    return 0;
  }

  return Math.floor(number);
}

/**
 * Cria a corrente para orgAuth.orgId e devolve o resumo que o ecrã recebe.
 * `channel` já vem validado pela route ("whatsapp" ou "teams").
 */
export async function createReadChainForOrg(
  orgAuth,
  { channel, rawRecipients, rawSteps, scheduledFor, timezone },
) {
  /* Canal à espera de ligação (#301): WhatsApp ou Teams. */
  const notConnected = await channelBlock(orgAuth.orgId, channel);
  if (notConnected) {
    throwHttpResponse(notConnected, 409);
  }

  const scheduledForIso = parseScheduledFor(scheduledFor);
  const isScheduled = Boolean(scheduledForIso);

  if (isScheduled && new Date(scheduledForIso).getTime() <= Date.now()) {
    throwHttpResponse({ error: "scheduledFor must be in the future." }, 400);
  }

  const enabled = await isReadChainsEnabled({
    organizationId: orgAuth.orgId,
    channel,
  });

  if (!enabled) {
    throwHttpResponse({ error: "Message sequences are turned off for this organization." }, 403);
  }

  const recipients = rawRecipients.map(normalizeRecipient).filter(Boolean);

  const dedupedRecipients = Array.from(
    new Map(recipients.map((r) => [String(r.userId), r])).values(),
  );

  if (dedupedRecipients.length === 0) {
    throwHttpResponse({ error: "At least one recipient with userId is required." }, 400);
  }

  await assertUsersBelongToOrg(
    orgAuth.admin,
    orgAuth.orgId,
    dedupedRecipients.map((recipient) => recipient.userId),
  );

  const steps = normalizeSteps(rawSteps);

  /*
   * Limites do plano (#187): o máximo de passos (antes fixo em 10) e o
   * conteúdo de cada passo (caracteres e ficheiros), lidos de uma vez.
   */
  const content = await checkMessageContent(
    orgAuth.orgId,
    steps.map((step) => ({ message: step.message, files: step.files })),
  );

  /* A Demo terminou (#209): ver continua, criar e enviar não. */
  const expired = planExpiredBody(content.orgLimits);
  if (expired) throwHttpResponse(expired, 403);

  const maxSteps = content.orgLimits.limits.chainMessages ?? Infinity;

  if (steps.length < 2 || steps.length > maxSteps) {
    throwHttpResponse(
      {
        error: `A message sequence must have between 2 and ${maxSteps} messages.`,
        code: steps.length > maxSteps ? "CHAIN_TOO_LONG" : undefined,
        limit: Number.isFinite(maxSteps) ? maxSteps : null,
      },
      400,
    );
  }

  if (content.body) {
    throwHttpResponse(content.body, 400);
  }

  /* Vídeos e documentos não saem pelo WhatsApp (#338): diz qual é o passo. */
  const filesProblem =
    channel === "whatsapp" ? whatsappFilesProblem(steps) : null;
  if (filesProblem) throwHttpResponse(filesProblem, 400);

  const emptyStepIndex = steps.findIndex(
    (step) => !stepHasFreeformContent(step),
  );

  if (emptyStepIndex !== -1) {
    throwHttpResponse(
      {
        error: `Message ${emptyStepIndex + 1} is empty. Add text, files, or images.`,
      },
      400,
    );
  }

  const parsedQuestions = parseChainStepQuestions(steps);

  if (parsedQuestions.error) {
    throwHttpResponse({ error: parsedQuestions.error }, 400);
  }

  /*
   * Links rastreados do plano (#189): os links novos entram na biblioteca
   * da organização, até 100. Reutilizar um link guardado não conta.
   */
  const links = await saveTrackedLinksWithinPlan(
    orgAuth.orgId,
    steps.flatMap((step) => step.trackedLinks),
    {
      orgLimits: content.orgLimits,
    },
  );
  if (links.body) {
    throwHttpResponse(links.body, 409);
  }

  /*
   * Limite diário de envios do canal (#188): uma corrente de N passos
   * conta N, todos no dia em que é criada (agendada ou não). Assim nunca
   * fica parada a meio por falta de envios num dia seguinte.
   */
  const daily = await claimDailySend(orgAuth.orgId, channel, {
    units: steps.length,
    sourceType: "message_chain",
    orgLimits: content.orgLimits,
  });
  if (daily.body) {
    throwHttpResponse(daily.body, 409);
  }

  let chain;
  try {
    chain = await createMessageChain({
      organizationId: orgAuth.orgId,
      createdByUserId: orgAuth.user.id,
      channel,
      status: isScheduled ? "scheduled" : "active",
      scheduledFor: scheduledForIso,
      timezone: timezone || null,
      recipientCount: dedupedRecipients.length,
    });
  } catch (err) {
    await releaseDailySend(daily.claimKey);
    throw err;
  }

  await setAdminDailySendSource(daily.claimKey, chain.id);

  /*
   * Os passos com pergunta ganham a sua linha em `question`, partilhada
   * por todos os destinatários da cadeia.
   */
  const stepsWithQuestions = await attachChainStepQuestions({
    steps,
    questions: parsedQuestions.questions,
    organizationId: orgAuth.orgId,
    createdByUserId: orgAuth.user.id,
    startAt: scheduledForIso,
  });

  const chainSteps = await createMessageChainSteps({
    chainId: chain.id,
    steps: stepsWithQuestions,
  });

  const chainRecipients = await createMessageChainRecipients({
    chainId: chain.id,
    recipients: dedupedRecipients,
  });

  const firstStep = chainSteps.find((step) => Number(step.step_index) === 1);

  if (!firstStep) {
    throwHttpResponse({ error: "Could not create the first message of the sequence." }, 500);
  }

  const auditReadChain = (extra = {}) =>
    recordAuditEvent(orgAuth, {
      action: AUDIT_ACTIONS.BROADCAST_READ_CHAIN_CREATED,
      entityType: "message_chain",
      entityId: chain.id,
      details: {
        channel,
        recipientCount: dedupedRecipients.length,
        stepCount: steps.length,
        scheduled: isScheduled,
        scheduledFor: scheduledForIso || null,
        ...extra,
      },
    });

  if (isScheduled) {
    await auditReadChain();

    return {
      ok: dedupedRecipients.length,
      failed: 0,
      sent: 0,
      waitingForReply: 0,
      scheduled: true,
      chainId: chain.id,
      recipientCount: dedupedRecipients.length,
      stepCount: steps.length,
      scheduledFor: scheduledForIso,
      timezone: timezone || null,
      results: chainRecipients.map((chainRecipient) => ({
        userId: chainRecipient.user_id,
        ok: true,
        sent: false,
        scheduled: true,
        waitingForReply: false,
        kind: "scheduled",
        stepIndex: 1,
        error: null,
        warning: null,
      })),
      note: "Read chain scheduled. Message 1 will be sent at the scheduled time, then the next messages will continue after read receipts.",
    };
  }

  const results = [];

  for (const chainRecipient of chainRecipients) {
    try {
      const sendResult = await sendReadChainStep({
        chain,
        chainRecipient,
        chainStep: firstStep,
        stepIndex: 1,
      });

      results.push({
        userId: chainRecipient.user_id,
        ok: sendResult.ok,
        sent: Boolean(sendResult.sent),
        waitingForReply: Boolean(sendResult.waitingForReply),
        kind: sendResult.kind || null,
        stepIndex: 1,
        error: sendResult.error || null,
        warning: sendResult.warning || null,
      });
    } catch (error) {
      results.push({
        userId: chainRecipient.user_id,
        ok: false,
        sent: false,
        waitingForReply: false,
        kind: "error",
        stepIndex: 1,
        error: error.message,
      });
    }
  }

  const okCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - okCount;
  const sentCount = results.filter((r) => r.sent).length;
  const waitingCount = results.filter((r) => r.waitingForReply).length;

  /* A 1.ª mensagem falhou para toda a gente: não conta como envio (#188). */
  if (okCount === 0) {
    await refundChainStepSends(chain.id, dailySendsDayStart(), 1);
  }

  await auditReadChain({
    ok: okCount,
    failed: failedCount,
    sent: sentCount,
    waitingForReply: waitingCount,
  });

  return {
    ok: okCount,
    failed: failedCount,
    sent: sentCount,
    waitingForReply: waitingCount,
    scheduled: false,
    chainId: chain.id,
    recipientCount: dedupedRecipients.length,
    stepCount: steps.length,
    results,
    error:
      okCount === 0
        ? results[0]?.error || "Read chain failed for all recipients."
        : null,
    note:
      waitingCount > 0
        ? "Some recipients had a closed WhatsApp window. The fallback template was sent and the chain step is waiting for their reply."
        : null,
  };
}
