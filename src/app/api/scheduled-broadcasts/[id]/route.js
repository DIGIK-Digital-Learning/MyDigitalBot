import { NextResponse } from "next/server";
import {
  updateScheduledBroadcast,
  deleteScheduledBroadcast,
} from "@/lib/repos/broadcast/scheduledBroadcasts.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import {
  cleanPatch,
  handleApiError,
  requireOrgForScheduledBroadcast,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { buildScheduledPayload } from "@/lib/services/broadcast/scheduledPayload";
import { refundScheduledSend } from "@/lib/repos/plans/adminDailySends.repo";
import { dailySendsDayStart } from "@/lib/plans/dailySends";
import { saveTrackedLinksWithinPlan } from "@/lib/services/plans/planLimits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_PATCH_FIELDS = [
  "scheduled_for",
  "timezone",
  "status",
];

const ALLOWED_MANUAL_STATUSES = new Set([
  "queued",
  "cancelled",
]);

const MUTABLE_STATUSES = new Set([
  "queued",
]);

const DELETABLE_STATUSES = new Set([
  "queued",
  "cancelled",
]);

function isValidDate(value) {
  if (typeof value !== "string") return false;

  const normalized = value.trim();

  if (!normalized) return false;

  return !Number.isNaN(
    new Date(normalized).getTime(),
  );
}

function isValidTimezone(value) {
  if (typeof value !== "string") return false;

  const normalized = value.trim();

  if (!normalized || normalized.length > 100) {
    return false;
  }

  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: normalized,
    }).format();

    return true;
  } catch {
    return false;
  }
}

export async function PATCH(req, { params }) {
  try {
    const { id } = await params;

    let body;

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 },
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }

    const orgAuth =
      await requireOrgForScheduledBroadcast(id, { permission: PERMISSIONS.SCHEDULED_EDIT });

    if (orgAuth.error) return orgAuth.error;

    if (
      !MUTABLE_STATUSES.has(
        String(orgAuth.broadcast.status),
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Only queued broadcasts can be updated.",
        },
        { status: 409 },
      );
    }

    const patch = cleanPatch(
      body,
      ALLOWED_PATCH_FIELDS,
    );

    if (
      Object.prototype.hasOwnProperty.call(
        patch,
        "status",
      )
    ) {
      if (
        typeof patch.status !== "string" ||
        !ALLOWED_MANUAL_STATUSES.has(
          patch.status,
        )
      ) {
        return NextResponse.json(
          {
            error:
              "Invalid manual status update.",
          },
          { status: 400 },
        );
      }
    }

    if (
      Object.prototype.hasOwnProperty.call(
        patch,
        "scheduled_for",
      ) &&
      !isValidDate(patch.scheduled_for)
    ) {
      return NextResponse.json(
        { error: "Invalid scheduled_for" },
        { status: 400 },
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(
        patch,
        "timezone",
      ) &&
      !isValidTimezone(patch.timezone)
    ) {
      return NextResponse.json(
        { error: "Invalid timezone" },
        { status: 400 },
      );
    }

    /*
     * O canal fixa o formato do payload (userIds vs recipients, abertura),
     * por isso não se muda numa agenda existente.
     */
    if (
      body.channel !== undefined &&
      body.channel !== orgAuth.broadcast.channel
    ) {
      return NextResponse.json(
        { error: "The channel of a scheduled broadcast cannot be changed." },
        { status: 400 },
      );
    }

    /*
     * O payload nunca é gravado como vem do cliente: passa pelas mesmas
     * validações do agendamento e o número de destinatários é recalculado.
     */
    if (body.payload !== undefined) {
      const built = await buildScheduledPayload({
        orgAuth,
        channel: orgAuth.broadcast.channel,
        payload: body.payload,
      });

      if (built.error) {
        return NextResponse.json({ error: built.error }, { status: 400 });
      }

      /* Links rastreados do plano (#189): um link novo na edição conta. */
      const links = await saveTrackedLinksWithinPlan(
        orgAuth.orgId,
        built.payload.trackedLinks,
      );
      if (links.body) {
        return NextResponse.json(links.body, { status: 409 });
      }

      patch.payload = built.payload;
      patch.recipient_count = built.recipientCount;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid fields provided to update.",
        },
        { status: 400 },
      );
    }

    const data = await updateScheduledBroadcast(
      orgAuth.broadcastId,
      patch,
    );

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

    return NextResponse.json({
      item: data,
    });
  } catch (err) {
    return handleApiError(
      err,
      "Failed to update scheduled broadcast",
    );
  }
}

export async function DELETE(_req, { params }) {
  try {
    const { id } = await params;

    const orgAuth =
      await requireOrgForScheduledBroadcast(id, { permission: PERMISSIONS.SCHEDULED_EDIT });

    if (orgAuth.error) return orgAuth.error;

    if (
      !DELETABLE_STATUSES.has(
        String(orgAuth.broadcast.status),
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Only queued or cancelled broadcasts can be deleted.",
        },
        { status: 409 },
      );
    }

    await deleteScheduledBroadcast(
      orgAuth.broadcastId,
    );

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

    return NextResponse.json({
      success: true,
    });
  } catch (err) {
    return handleApiError(
      err,
      "Failed to delete scheduled broadcast",
    );
  }
}