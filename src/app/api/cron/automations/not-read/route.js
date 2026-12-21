import { NextResponse } from "next/server";
import { runMessageUnreadAutomations } from "@/lib/services/automations/messageUnreadJob";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

function isAuthorized(req) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return false;
  }

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const xCronSecret = req.headers.get("x-cron-secret") || "";

  return bearer === cronSecret || xCronSecret === cronSecret;
}

async function handler(req) {
  try {
    if (!isAuthorized(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let limitOrganizations = null;

    try {
      const url = new URL(req.url);
      const raw = url.searchParams.get("organizationId");

      if (raw) {
        limitOrganizations = Number(raw);
      }
    } catch {
      // ignore this error
    }

    return NextResponse.json(await runMessageUnreadAutomations({ limitOrganizations }));
  } catch (error) {
    console.error("[Automations][MessageUnread]", error);

    return NextResponse.json(
      { error: error?.message || String(error) },
      { status: 500 },
    );
  }
}

export async function GET(req) {
  return handler(req);
}

export async function POST(req) {
  return handler(req);
}
