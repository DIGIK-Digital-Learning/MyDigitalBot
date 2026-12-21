import { NextResponse } from "next/server";
import { sendDueDelayedChainSteps } from "@/lib/services/broadcast/readChains/sendDelayedChainStepsJob";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

function isAuthorized(req) {
  const secret = process.env.CRON_SECRET;

  if (!secret) return false;

  const cronSecret = req.headers.get("x-cron-secret");
  const auth = req.headers.get("authorization") || "";

  return cronSecret === secret || auth === `Bearer ${secret}`;
}

async function processDueDelayedSteps(req) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const limitParam = Number(url.searchParams.get("limit") || 50);
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(limitParam, 1), 100)
    : 50;

  return NextResponse.json(await sendDueDelayedChainSteps({ limit }));
}

export async function POST(req) {
  try {
    return await processDueDelayedSteps(req);
  } catch (error) {
    console.error("[cron/read-chain-delays] failed:", error);

    return NextResponse.json(
      {
        ok: false,
        error:
          error.message || "Failed to process delayed read chain messages.",
      },
      { status: 500 },
    );
  }
}

export async function GET(req) {
  return POST(req);
}
