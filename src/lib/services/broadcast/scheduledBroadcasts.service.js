/**
 * Mensagens agendadas: agendar, editar, cancelar e eliminar, com as regras
 * do plano (#186 agendadas, #187 conteúdo, #188 envios por dia, #189 links,
 * #209 Demo terminada, #301 canal por ligar).
 *
 * A route valida a forma do pedido e o acesso; aqui ficam as regras. As
 * recusas saem com throwHttpError / throwHttpResponse.
 */
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { throwHttpError, throwHttpResponse } from "@/lib/http/httpErrors";
import { dailySendsDayStart } from "@/lib/plans/dailySends";
import { messageContentProblem } from "@/lib/plans/messageLimits";
import {
  refundScheduledSend,
  setAdminDailySendSource,
} from "@/lib/repos/plans/adminDailySends.repo";
import {
  countManualQueuedBroadcasts,
  createScheduledBroadcast,
  deleteScheduledBroadcast,
  getOrgScheduledBroadcasts,
  updateScheduledBroadcast,
} from "@/lib/repos/broadcast/scheduledBroadcasts.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { creatorEmails } from "@/lib/services/broadcast/creatorEmails";
import { buildScheduledPayload } from "@/lib/services/broadcast/scheduledPayload";
import { channelBlock } from "@/lib/services/broadcast/whatsappChannel";
import { whatsappFilesProblem } from "@/lib/services/broadcast/whatsappFiles";
import {
  claimDailySend,
  getOrgLimits,
  hasRoomFor,
  limitReachedBody,
  planExpiredBody,
  releaseDailySend,
  saveTrackedLinksWithinPlan,
} from "@/lib/services/plans/planLimits";

/** As agendadas da organização, com o email de quem criou cada uma. */
export async function listScheduledBroadcasts(orgId, { source, deps = {} } = {}) {
  const list = deps.getOrgScheduledBroadcasts || getOrgScheduledBroadcasts;
  const rows = await list(orgId, { source });
  const emails = await creatorEmails(
    rows.map((row) => row.created_by_user_id),
    { deps },
  );

  return rows.map((row) => ({
    ...row,
    created_by_email: emails[row.created_by_user_id] ?? null,
  }));
}

const MUTABLE_STATUSES = new Set(["queued"]);

const DELETABLE_STATUSES = new Set(["queued", "cancelled"]);

/* Vídeos e documentos não saem pelo WhatsApp (#338): nem se agendam. */
function assertWhatsappFiles(channel, payload) {
  if (channel !== "whatsapp" || payload?.openingOnly) return;

  const problem = whatsappFilesProblem({ files: payload?.files });
  if (problem) throwHttpResponse(problem, 400);
}

/**
 * Agenda uma mensagem. `channel` já vem validado ("teams" ou "whatsapp")
 * e o acesso já foi confirmado pela route.
 */
export async function scheduleBroadcastForOrg(
  orgAuth,
  { channel, scheduledFor, timezone, payload },
) {
  /* Canal à espera de ligação (#301): WhatsApp ou Teams. */
  const notConnected = await channelBlock(orgAuth.orgId, channel);
  if (notConnected) throwHttpResponse(notConnected, 409);

  const when = new Date(scheduledFor);

  if (Number.isNaN(when.getTime())) {
    throwHttpError("Invalid scheduledFor date", 400);
  }

  if (when.getTime() <= Date.now()) {
    throwHttpError("Scheduled date must be in the future", 400);
  }

  /*
   * Limite de mensagens agendadas do plano (#186): contam só as agendadas
   * à mão que ainda estão à espera (queued). As das automações não contam
   * e nunca são bloqueadas. Antes de montar o envio, que vai buscar os
   * destinatários: se a conta está cheia, não vale a pena.
   */
  const orgLimits = await getOrgLimits(orgAuth.orgId);

  /* A Demo terminou (#209): ver continua, criar e enviar não. */
  const expired = planExpiredBody(orgLimits);
  if (expired) throwHttpResponse(expired, 403);

  const queuedCount = await countManualQueuedBroadcasts(orgAuth.orgId);

  if (!hasRoomFor(orgLimits.limits.scheduledMessages, queuedCount)) {
    throwHttpResponse(
      limitReachedBody("SCHEDULED_LIMIT_REACHED", "scheduledMessages", orgLimits),
      409,
    );
  }

  /* Conteúdo da mensagem dentro do plano (#187): caracteres e ficheiros. */
  const contentProblem = messageContentProblem(
    {
      message: payload?.message || "",
      files: Array.isArray(payload?.files) ? payload.files : [],
    },
    orgLimits.limits,
  );

  if (contentProblem) {
    throwHttpResponse(
      {
        error: `Plan limit reached: ${contentProblem.code}`,
        code: contentProblem.code,
        plan: orgLimits.plan?.name ?? null,
        limit: contentProblem.limit,
      },
      400,
    );
  }

  assertWhatsappFiles(channel, payload);

  const built = await buildScheduledPayload({
    orgAuth,
    channel,
    payload,
  });

  if (built.error) throwHttpError(built.error, 400);

  /*
   * Links rastreados do plano (#189): os links novos entram na biblioteca
   * da organização, até 100. Reutilizar um link guardado não conta.
   */
  const links = await saveTrackedLinksWithinPlan(orgAuth.orgId, built.payload.trackedLinks, {
    orgLimits: orgLimits,
  });

  if (links.body) throwHttpResponse(links.body, 409);

  /*
   * Limite diário de envios do canal (#188): uma agendada conta no dia em
   * que é agendada, não no dia em que sai. Cancelá-la ou eliminá-la no
   * mesmo dia devolve o envio.
   */
  const daily = await claimDailySend(orgAuth.orgId, channel, {
    sourceType: "scheduled_broadcast",
    orgLimits,
  });

  if (daily.body) throwHttpResponse(daily.body, 409);

  let row;
  try {
    row = await createScheduledBroadcast({
      organization_id: orgAuth.orgId,
      created_by_user_id: orgAuth.user.id,
      channel,
      status: "queued",
      scheduled_for: when.toISOString(),
      timezone: timezone || null,
      payload: built.payload,
      recipient_count: built.recipientCount,
    });
  } catch (err) {
    await releaseDailySend(daily.claimKey);
    throw err;
  }

  await setAdminDailySendSource(daily.claimKey, row.id);

  const isGroupBroadcast = Array.isArray(built.payload.groupIds);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.BROADCAST_SCHEDULED,
    entityType: "scheduled_broadcast",
    entityId: row?.id,
    details: {
      channel,
      ...(isGroupBroadcast
        ? { groupCount: built.recipientCount }
        : { recipientCount: built.recipientCount }),
      scheduledFor: when.toISOString(),
      timezone: timezone || null,
    },
  });

  return row;
}

/**
 * Só as agendadas à espera (queued) se editam. A route chama isto antes de
 * validar os campos, para a recusa ser a mesma de sempre.
 */
export function assertScheduledBroadcastIsMutable(orgAuth) {
  if (!MUTABLE_STATUSES.has(String(orgAuth.broadcast.status))) {
    throwHttpError("Only queued broadcasts can be updated.", 409);
  }
}

/**
 * Edita orgAuth.broadcast (requireOrgForScheduledBroadcast). `patch` já vem
 * limpo e validado pela route (scheduled_for, timezone, status); `channel`
 * e `payload` vêm do pedido tal como chegaram.
 */
export async function updateScheduledBroadcastForOrg(orgAuth, patch, { channel, payload }) {
  /*
   * O canal fixa o formato do payload (userIds vs recipients, abertura),
   * por isso não se muda numa agenda existente.
   */
  if (channel !== undefined && channel !== orgAuth.broadcast.channel) {
    throwHttpError("The channel of a scheduled broadcast cannot be changed.", 400);
  }

  /*
   * O payload nunca é gravado como vem do cliente: passa pelas mesmas
   * validações do agendamento e o número de destinatários é recalculado.
   */
  if (payload !== undefined) {
    /* Cancelar é sempre possível, mesmo com um ficheiro que não sai. */
    if (patch.status !== "cancelled") {
      assertWhatsappFiles(orgAuth.broadcast.channel, payload);
    }

    const built = await buildScheduledPayload({
      orgAuth,
      channel: orgAuth.broadcast.channel,
      payload,
    });

    if (built.error) throwHttpError(built.error, 400);

    /* Links rastreados do plano (#189): um link novo na edição conta. */
    const links = await saveTrackedLinksWithinPlan(orgAuth.orgId, built.payload.trackedLinks);

    if (links.body) throwHttpResponse(links.body, 409);

    patch.payload = built.payload;
    patch.recipient_count = built.recipientCount;
  }

  if (Object.keys(patch).length === 0) {
    throwHttpError("No valid fields provided to update.", 400);
  }

  const data = await updateScheduledBroadcast(orgAuth.broadcastId, patch);

  /*
   * Limite diário de envios (#188): cancelar uma agendada no dia em que
   * foi agendada devolve o envio ao canal dela. Noutro dia não muda nada.
   */
  if (patch.status === "cancelled") {
    await refundScheduledSend(orgAuth.broadcastId, dailySendsDayStart());
  }

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.BROADCAST_SCHEDULE_UPDATED,
    entityType: "scheduled_broadcast",
    entityId: orgAuth.broadcastId,
    details: {
      fields: Object.keys(patch),
      status: patch.status ?? null,
      scheduledFor: patch.scheduled_for ?? null,
      channel: data?.channel ?? null,
    },
  });

  return data;
}

/** Elimina orgAuth.broadcast, se ainda estiver à espera ou cancelada. */
export async function deleteScheduledBroadcastForOrg(orgAuth) {
  if (!DELETABLE_STATUSES.has(String(orgAuth.broadcast.status))) {
    throwHttpError("Only queued or cancelled broadcasts can be deleted.", 409);
  }

  await deleteScheduledBroadcast(orgAuth.broadcastId);

  /* Eliminar no mesmo dia também devolve o envio (#188). */
  await refundScheduledSend(orgAuth.broadcastId, dailySendsDayStart());

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.BROADCAST_SCHEDULE_DELETED,
    entityType: "scheduled_broadcast",
    entityId: orgAuth.broadcastId,
    details: {
      status: orgAuth.broadcast?.status ?? null,
      scheduledFor: orgAuth.broadcast?.scheduled_for ?? null,
    },
  });
}
