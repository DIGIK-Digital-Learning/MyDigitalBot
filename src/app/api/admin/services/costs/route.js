export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import { getServiceCosts } from "@/lib/services/platform/platformServices.service";

/*
 * Custos de todos os serviços (#361), só para a equipa DIGIK.
 * GET ?from=2026-01&to=2026-12, os dois meses incluídos.
 */
export async function GET(request) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const query = new URL(request.url).searchParams;
    const items = await getServiceCosts({ from: query.get("from"), to: query.get("to") });
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return handleApiError(error, "Failed to load service costs");
  }
}
