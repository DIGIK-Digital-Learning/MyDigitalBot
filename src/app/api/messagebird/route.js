/* --------------------
WhatsApp inbound webhook + read receipt webhook
----------------------*/
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse, after } from "next/server";
import {
  isFreshTimestamp,
  isValidBirdSignature,
} from "@/lib/services/whatsapp/birdSignature";
import {
  processBirdEvent,
  recordBirdEvent,
} from "@/lib/services/whatsapp/webhook/webhookEvents.service";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "messagebird",
  });
}

export async function POST(req) {
  const rawBody = await req.text();

  const sigHeader = req.headers.get("messagebird-signature") ?? "";

  const tsHeader = req.headers.get("messagebird-request-timestamp") ?? "";

  /*
   * Prevent replaying old signed webhook
   * requests.
   */
  if (!isFreshTimestamp(tsHeader)) {
    console.warn("Expired or invalid MessageBird timestamp");

    return new NextResponse("invalid timestamp", {
      status: 401,
    });
  }

  const proto = req.headers.get("x-forwarded-proto") || "https";

  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");

  if (!host) {
    console.warn("MessageBird webhook missing host");

    return new NextResponse("invalid webhook URL", {
      status: 401,
    });
  }

  const fullUrl = `${proto}://${host}${req.nextUrl.pathname}${req.nextUrl.search}`;

  const ok = isValidBirdSignature(sigHeader, tsHeader, fullUrl, rawBody);

  if (!ok) {
    console.warn("Invalid signature");

    return new NextResponse("invalid signature", {
      status: 401,
    });
  }

  let evt;
  try {
    evt = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: true });
  }

  /*
   * O evento fica gravado antes do 200; repetições não voltam a ser processadas.
   * Se a gravação falhar, devolvemos 503 para o Bird repetir. O processamento
   * continua em segundo plano, com estado registado e falhas de estado só em log.
   */
  let recorded;

  try {
    recorded = await recordBirdEvent(evt, rawBody);
  } catch (err) {
    console.error("Falha ao gravar evento do webhook do Bird", err);
    return NextResponse.json({ error: "temporarily unavailable" }, { status: 503 });
  }

  if (!recorded.inserted) {
    console.log("Evento repetido do Bird ignorado", recorded.eventKey);
    return NextResponse.json({ ok: true, duplicate: true });
  }

  after(() => processBirdEvent(recorded.id, evt));

  return NextResponse.json({
    ok: true,
  });
}
