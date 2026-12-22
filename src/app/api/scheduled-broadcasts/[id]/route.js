import { NextResponse } from "next/server";
import {
  assertScheduledBroadcastIsMutable,
  deleteScheduledBroadcastForOrg,
  updateScheduledBroadcastForOrg,
} from "@/lib/services/broadcast/scheduledBroadcasts.service";
import {
  cleanPatch,
  handleApiError,
  requireOrgForScheduledBroadcast,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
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

    /* Só as agendadas à espera se editam (409 antes das validações). */
    assertScheduledBroadcastIsMutable(orgAuth);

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

    const data = await updateScheduledBroadcastForOrg(orgAuth, patch, {
      channel: body.channel,
      payload: body.payload,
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

    await deleteScheduledBroadcastForOrg(orgAuth);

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