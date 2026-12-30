import { NextResponse } from "next/server";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { listClosedChains } from "@/lib/services/broadcast/readChains/openChains";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = ["completed", "failed", "stopped", "cancelled"];

/*
 * Correntes que já acabaram (#355), 20 de cada vez. `status` fica só com as
 * desse estado e `before` (o nextBefore da resposta anterior) pede as seguintes.
 */
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const rawOrgId = searchParams.get("orgId");
    const status = searchParams.get("status");
    const before = searchParams.get("before");

    if (rawOrgId == null || rawOrgId === "") {
      return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
    }
    if (status && !STATUSES.includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    if (before && Number.isNaN(new Date(before).getTime())) {
      return NextResponse.json({ error: "Invalid before" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(rawOrgId, { permission: PERMISSIONS.SCHEDULED_VIEW });
    if (orgAuth.error) return orgAuth.error;

    return NextResponse.json(
      await listClosedChains(orgAuth.orgId, { status, before }),
    );
  } catch (err) {
    return handleApiError(err, "Failed to load finished message chains");
  }
}
