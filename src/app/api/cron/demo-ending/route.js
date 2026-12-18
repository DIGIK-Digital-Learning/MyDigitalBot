export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { sendDemoEndingNotices } from "@/lib/services/plans/demoEnding.service";

/* #248 parte 2: aviso diário «A tua Demo acaba a …». Só com o CRON_SECRET. */
function isAuthorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const cronSecret = req.headers.get("x-cron-secret");
  const auth = req.headers.get("authorization") || "";
  return cronSecret === secret || auth === `Bearer ${secret}`;
}

export async function GET(req) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await sendDemoEndingNotices();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[cron/demo-ending] failed", error);
    return NextResponse.json({ error: "Demo ending notices failed" }, { status: 500 });
  }
}
