export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import { listOfferHistory } from "@/lib/services/plans/organizationOffers.service";

/* Histórico de propostas de uma organização (#358), só para a equipa DIGIK. */
export async function GET(_req, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id } = await params;
    const orgId = parsePositiveInt(id);
    if (!orgId) {
      return NextResponse.json({ error: "Invalid organization" }, { status: 400 });
    }

    return NextResponse.json({ ok: true, items: await listOfferHistory(orgId) });
  } catch (err) {
    return handleApiError(err, "Failed to load offer history");
  }
}
