import { NextResponse } from "next/server";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  countClosedChains,
  listOpenChains,
} from "@/lib/services/broadcast/readChains/openChains";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Correntes agendadas e a decorrer da organização (Mensagens agendadas), e
 * quantas já acabaram. Essas pedem-se por partes em /history.
 */
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const rawOrgId = searchParams.get("orgId");

    if (rawOrgId == null || rawOrgId === "") {
      return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(rawOrgId, { permission: PERMISSIONS.SCHEDULED_VIEW });
    if (orgAuth.error) return orgAuth.error;

    const [items, closed] = await Promise.all([
      listOpenChains(orgAuth.orgId),
      countClosedChains(orgAuth.orgId),
    ]);

    return NextResponse.json({ items, closed });
  } catch (err) {
    return handleApiError(err, "Failed to load message chains");
  }
}
