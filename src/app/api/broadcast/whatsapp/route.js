import { NextResponse } from "next/server";
import { sendWhatsappBroadcast } from "@/lib/services/broadcast/sendWhatsappBroadcast";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import {
  assertUsersBelongToOrg,
  handleApiError,
  requireAllRecipientsToBeKnownUsers,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { parseOpeningOptions } from "@/lib/services/broadcast/openingOptions";
import { parseQuestionOptions } from "@/lib/questions/questionOptions";
import {
  checkMessageContent,
  claimDailySend,
  planExpiredBody,
  releaseDailySend,
  saveTrackedLinksWithinPlan,
} from "@/lib/services/plans/planLimits";
import { channelBlock } from "@/lib/services/broadcast/whatsappChannel";
import { whatsappFilesProblem } from "@/lib/services/broadcast/whatsappFiles";

export async function POST(req) {
  try {
    const body = await req.json();

    const orgAuth = await requireOwnedOrg(body?.orgId, { permission: PERMISSIONS.SEND_WHATSAPP });
    if (orgAuth.error) return orgAuth.error;

    /* À espera de ligação do WhatsApp (#301): ainda não há canal. */
    const notConnected = await channelBlock(orgAuth.orgId, "whatsapp");
    if (notConnected) return NextResponse.json(notConnected, { status: 409 });

    const recipientUserIds = requireAllRecipientsToBeKnownUsers(
      body?.recipients,
    );
    await assertUsersBelongToOrg(
      orgAuth.admin,
      orgAuth.orgId,
      recipientUserIds,
    );

    const opening = parseOpeningOptions(body);

    if (opening.error) {
      return NextResponse.json({ error: opening.error }, { status: 400 });
    }

    const question = parseQuestionOptions(body);

    if (question.error) {
      return NextResponse.json({ error: question.error }, { status: 400 });
    }

    /*
     * Conteúdo da mensagem dentro do plano (#187): caracteres e ficheiros.
     * Os imageUrls são as mesmas imagens que já vão em files, por isso só se
     * contam os files.
     */
    const content = await checkMessageContent(orgAuth.orgId, {
      message: body?.message || "",
      files: Array.isArray(body?.files) ? body.files : [],
    });
    /* A Demo terminou (#209): ver continua, criar e enviar não. */
    const expired = planExpiredBody(content.orgLimits);
    if (expired) return NextResponse.json(expired, { status: 403 });

    if (content.body) {
      return NextResponse.json(content.body, { status: 400 });
    }

    /* Vídeos e documentos não saem pelo WhatsApp (#338). */
    const filesProblem = opening.openingOnly
      ? null
      : whatsappFilesProblem({ files: body?.files });
    if (filesProblem) return NextResponse.json(filesProblem, { status: 400 });

    /*
     * Links rastreados do plano (#189): os links novos entram na biblioteca
     * da organização, até 100. Reutilizar um link guardado não conta.
     */
    const links = await saveTrackedLinksWithinPlan(orgAuth.orgId, body?.trackedLinks, {
      orgLimits: content.orgLimits,
    });
    if (links.body) {
      return NextResponse.json(links.body, { status: 409 });
    }

    /*
     * Limite diário de envios do canal (#188): este envio conta 1, seja para
     * quantos colaboradores for. Reserva-se antes de enviar; se não chegar a
     * ninguém, devolve-se.
     */
    const daily = await claimDailySend(orgAuth.orgId, "whatsapp", {
      orgLimits: content.orgLimits,
    });
    if (daily.body) {
      return NextResponse.json(daily.body, { status: 409 });
    }

    let result;
    try {
      result = await sendWhatsappBroadcast({
        orgId: orgAuth.orgId,
        message: body?.message || "",
        files: Array.isArray(body?.files) ? body.files : [],
        imageUrls: Array.isArray(body?.imageUrls) ? body.imageUrls : [],
        trackedLinks: Array.isArray(body?.trackedLinks)
          ? body.trackedLinks
          : [],
        recipients: recipientUserIds.map((userId) => ({ userId })),
        openingBody: opening.openingBody,
        openingOnly: opening.openingOnly,
        scheduledBroadcastId: null,
        createdByUserId: null,
        chainMetadata: null,
        question: question.question,
      });
    } catch (err) {
      await releaseDailySend(daily.claimKey);
      throw err;
    }

    if (!result?.ok) await releaseDailySend(daily.claimKey);

    await recordAuditEvent(orgAuth, {
      action: AUDIT_ACTIONS.BROADCAST_SENT,
      entityId: result?.sendGroupId,
      details: {
        channel: "whatsapp",
        recipientCount: recipientUserIds.length,
        ok: result?.ok ?? 0,
        failed: result?.failed ?? 0,
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "WhatsApp broadcast failed");
  }
}
