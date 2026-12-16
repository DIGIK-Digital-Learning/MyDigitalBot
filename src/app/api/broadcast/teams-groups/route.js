export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import {
  assertTeamsGroupsBelongToOrg,
  handleApiError,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { sendTeamsGroupBroadcast } from "@/lib/services/broadcast/sendTeamsGroupBroadcast";
import {
  checkMessageContent,
  claimDailySend,
  planExpiredBody,
  releaseDailySend,
} from "@/lib/services/plans/planLimits";
import {
  assertGroupBroadcastContent,
  parseGroupIds,
} from "@/lib/services/broadcast/groupBroadcastOptions";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { channelBlock } from "@/lib/services/broadcast/whatsappChannel";

/* Envio imediato para grupos do Teams (#166). */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));

    const orgAuth = await requireOwnedOrg(body?.orgId, { permission: PERMISSIONS.SEND_TEAMS });
    if (orgAuth.error) return orgAuth.error;

    /* Teams à espera de ligação (#301). */
    const notConnected = await channelBlock(orgAuth.orgId, "teams");
    if (notConnected) return NextResponse.json(notConnected, { status: 409 });

    assertGroupBroadcastContent(body);

    /* Conteúdo da mensagem dentro do plano (#187): caracteres e ficheiros. */
    const content = await checkMessageContent(orgAuth.orgId, {
      message: typeof body?.message === "string" ? body.message : "",
      files: Array.isArray(body?.files) ? body.files : [],
    });
    /* A Demo terminou (#209): ver continua, criar e enviar não. */
    const expired = planExpiredBody(content.orgLimits);
    if (expired) return NextResponse.json(expired, { status: 403 });

    if (content.body) {
      return NextResponse.json(content.body, { status: 400 });
    }

    const groups = await assertTeamsGroupsBelongToOrg(
      orgAuth.admin,
      orgAuth.orgId,
      parseGroupIds(body?.groupIds),
    );

    /*
     * Limite diário de envios do canal (#188): um envio para grupos conta 1
     * nos envios do Teams, seja para quantos grupos for.
     */
    const daily = await claimDailySend(orgAuth.orgId, "teams", {
      orgLimits: content.orgLimits,
    });
    if (daily.body) {
      return NextResponse.json(daily.body, { status: 409 });
    }

    let result;
    try {
      result = await sendTeamsGroupBroadcast({
        orgId: orgAuth.orgId,
        groupIds: groups.map((group) => group.id),
        message: typeof body?.message === "string" ? body.message : "",
        files: Array.isArray(body?.files) ? body.files : [],
        imageUrls: Array.isArray(body?.imageUrls) ? body.imageUrls : [],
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
        channel: "teams",
        groupCount: groups.length,
        ok: result?.ok ?? 0,
        failed: result?.failed ?? 0,
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "Failed to send Teams group broadcast");
  }
}
