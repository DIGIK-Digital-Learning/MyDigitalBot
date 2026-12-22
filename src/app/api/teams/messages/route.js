// /src/app/api/teams/messages/route.js

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, requireValidTeamsRequest } from "@/lib/auth/guards";
import { handleTeamsActivity } from "@/lib/services/teams/webhook/handleTeamsActivity";

export async function POST(req) {
  try {
    let activity;

    try {
      activity = await req.json();
    } catch {
      return NextResponse.json(
        {
          error: "Invalid JSON body",
        },
        {
          status: 400,
        },
      );
    }

    if (!activity || typeof activity !== "object" || Array.isArray(activity)) {
      return NextResponse.json(
        {
          error: "Invalid Teams activity",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * Validate that this really came from
     * Microsoft Teams before processing it.
     */
    const teamsAuth = await requireValidTeamsRequest(req, activity);

    if (teamsAuth.error) {
      return teamsAuth.error;
    }

    await handleTeamsActivity(activity);

    return NextResponse.json(
      {
        ok: true,
      },
      {
        status: 200,
      },
    );
  } catch (error) {
    return handleApiError(error, "Failed to process Teams message");
  }
}

export async function GET() {
  return NextResponse.json({
    status: 200,
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,

    headers: {
      Allow: "GET, POST, OPTIONS",
    },
  });
}
