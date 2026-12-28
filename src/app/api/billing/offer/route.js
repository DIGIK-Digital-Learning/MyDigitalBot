export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, parsePositiveInt, requireOwnedOrg } from "@/lib/auth/guards";
import { ADMIN_ONLY } from "@/lib/auth/permissions";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import {
  acceptCustomerOffer,
  getCustomerOffer,
} from "@/lib/services/plans/customerOffer.service";

const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });

/* A proposta à medida da organização (#333), ou null. Só Administradores. */
export async function GET(request) {
  try {
    if (!isStoreEnabled()) return notFound();

    const orgId = parsePositiveInt(request.nextUrl.searchParams.get("orgId"));
    if (!orgId) return NextResponse.json({ error: "Invalid organization id" }, { status: 400 });

    const orgAuth = await requireOwnedOrg(orgId, { permission: ADMIN_ONLY });
    if (orgAuth.error) return orgAuth.error;

    return NextResponse.json({ ok: true, item: await getCustomerOffer(orgAuth.orgId) });
  } catch (error) {
    return handleApiError(error, "Failed to load offer");
  }
}

/* «Aceitar proposta»: { orgId, offerId }. */
export async function POST(request) {
  try {
    if (!isStoreEnabled()) return notFound();

    const body = await request.json().catch(() => null);
    const orgId = parsePositiveInt(body?.orgId);
    const offerId = parsePositiveInt(body?.offerId);
    if (!orgId || !offerId) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: ADMIN_ONLY });
    if (orgAuth.error) return orgAuth.error;

    const result = await acceptCustomerOffer({
      orgId: orgAuth.orgId,
      offerId,
      user: orgAuth.user,
    });
    if (result.error) {
      return NextResponse.json({ error: result.error, code: result.error }, { status: 409 });
    }
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "Failed to accept offer");
  }
}
