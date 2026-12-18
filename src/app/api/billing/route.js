export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, parsePositiveInt, requireOwnedOrg } from "@/lib/auth/guards";
import { ADMIN_ONLY } from "@/lib/auth/permissions";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import { getBillingOverview } from "@/lib/services/billing/planPurchase.service";

/* «Plano e pagamento»: o plano atual, os planos à venda e a faturação. Só Administradores. */
export async function GET(request) {
  try {
    if (!isStoreEnabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const orgId = parsePositiveInt(request.nextUrl.searchParams.get("orgId"));
    if (!orgId) return NextResponse.json({ error: "Invalid organization id" }, { status: 400 });

    const orgAuth = await requireOwnedOrg(orgId, { permission: ADMIN_ONLY });
    if (orgAuth.error) return orgAuth.error;

    const item = await getBillingOverview(orgAuth.orgId);
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    return handleApiError(error, "Failed to load billing");
  }
}
