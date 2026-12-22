import { NextResponse } from "next/server";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { sendPermissionFor } from "@/lib/auth/permissions";
import { scheduleBroadcastForOrg } from "@/lib/services/broadcast/scheduledBroadcasts.service";

/* As regras do agendamento estão em services/broadcast/scheduledBroadcasts.service.js. */

export async function POST(req) {
  try {
    const body = await req.json();

    const { orgId, channel, scheduledFor, timezone, payload } = body;

    if (!orgId || !channel || !scheduledFor || !payload) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: sendPermissionFor(channel) });
    if (orgAuth.error) return orgAuth.error;

    if (!["teams", "whatsapp"].includes(channel)) {
      return NextResponse.json({ error: "Invalid channel" }, { status: 400 });
    }

    const row = await scheduleBroadcastForOrg(orgAuth, {
      channel,
      scheduledFor,
      timezone,
      payload,
    });

    return NextResponse.json({ ok: true, item: row });
  } catch (err) {
    return handleApiError(err, "Failed to schedule broadcast");
  }
}
