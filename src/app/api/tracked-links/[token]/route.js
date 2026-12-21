import { NextResponse } from "next/server";
import { getHttpStatus } from "@/lib/http/httpErrors";
import { registerTrackedLinkClick } from "@/lib/services/broadcast/trackedLinks";

function getClientIp(req) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }

  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  return "";
}

export async function GET(req, { params }) {
  try {
    const resolvedParams = await params;
    const token = String(resolvedParams?.token || "").trim();

    if (!token) {
      return NextResponse.json({ error: "Missing token" }, { status: 400 });
    }

    const trackedLink = await registerTrackedLinkClick(token, {
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent") || null,
      referer: req.headers.get("referer") || null,
    });

    return NextResponse.json({
      ok: true,
      destinationUrl: trackedLink.destination_url,
      linkLabel: trackedLink.link_label,
    });
  } catch (err) {
    /* Link desconhecido ou destino não permitido: recusa sem registar erro. */
    const status = getHttpStatus(err);
    if (status < 500) {
      return NextResponse.json({ error: err.message }, { status });
    }

    console.error("Tracked link resolve error:", err);
    return NextResponse.json(
      { error: err.message || String(err) },
      { status: 500 },
    );
  }
}
