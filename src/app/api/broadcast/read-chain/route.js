export const runtime = "nodejs";

import { NextResponse } from "next/server";
import {
  handleApiError,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { sendPermissionFor } from "@/lib/auth/permissions";
import { createReadChainForOrg } from "@/lib/services/broadcast/readChains/createReadChain.service";

/* As regras da corrente estão em services/broadcast/readChains/createReadChain.service.js. */

export async function POST(req) {
  try {
    const body = await req.json();

    const {
      orgId,
      channel = "whatsapp",
      recipients: rawRecipients = [],
      steps: rawSteps = [],
      scheduledFor = null,
      timezone = null,
    } = body || {};

    const orgAuth = await requireOwnedOrg(orgId, { permission: sendPermissionFor(channel) });
    if (orgAuth.error) return orgAuth.error;

    if (!["whatsapp", "teams"].includes(channel)) {
      return NextResponse.json(
        { error: "Message sequences only support WhatsApp and Teams." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      await createReadChainForOrg(orgAuth, {
        channel,
        rawRecipients,
        rawSteps,
        scheduledFor,
        timezone,
      }),
    );
  } catch (error) {
    /*
     * Recusas com corpo próprio, incluindo o 500 «Could not create the first
     * message», que tem de chegar com esta mensagem e não com a genérica.
     */
    if (error?.responseBody) {
      return NextResponse.json(error.responseBody, { status: error.status });
    }

    return handleApiError(error, "Failed to create read chain");
  }
}

export async function GET() {
  return Response.json({
    ok: true,
    route: "/api/broadcast/read-chain",
  });
}
