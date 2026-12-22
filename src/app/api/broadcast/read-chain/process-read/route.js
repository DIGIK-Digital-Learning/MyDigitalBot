export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { isHttpRefusal } from "@/lib/http/httpErrors";
import { processReadChainForMessageId } from "@/lib/services/broadcast/readChains/processReadChainAfterRead";

function isAuthorized(req) {
  const secret = process.env.CRON_SECRET;

  if (!secret) return false;

  const authHeader = req.headers.get("authorization");
  const cronHeader = req.headers.get("x-cron-secret");

  return authHeader === `Bearer ${secret}` || cronHeader === secret;
}

export async function POST(req) {
  try {
    if (!isAuthorized(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { messageDbId } = body;

    if (!messageDbId) {
      return NextResponse.json(
        { error: "messageDbId is required" },
        { status: 400 },
      );
    }

    return NextResponse.json(await processReadChainForMessageId(messageDbId));
  } catch (error) {
    /* Mensagem que não existe, não é de corrente ou ainda não foi lida. */
    if (isHttpRefusal(error)) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[read-chain/process-read] failed:", error);

    return NextResponse.json(
      {
        ok: false,
        error: error.message || "Failed to process read chain message.",
      },
      { status: 500 },
    );
  }
}
