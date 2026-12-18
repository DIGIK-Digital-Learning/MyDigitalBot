export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, parsePositiveInt, requireOwnedOrg } from "@/lib/auth/guards";
import { ADMIN_ONLY } from "@/lib/auth/permissions";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import { startPlanPurchase } from "@/lib/services/billing/planPurchase.service";

const STATUS = {
  PLAN_NOT_PURCHASABLE: 400,
  PLAN_ALREADY_ACTIVE: 409,
  INVALID_BILLING: 422,
  ORG_NOT_FOUND: 404,
  PAYMENT_PROVIDER_UNKNOWN: 503,
  PAYMENT_PROVIDER_NOT_CONFIGURED: 503,
  VIES_UNAVAILABLE: 503,
  PLAN_PRICE_MISSING: 409,
};

/* «Ativar plano»: grava a faturação, cria a compra e devolve o link para pagar. */
export async function POST(request) {
  try {
    if (!isStoreEnabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const orgId = parsePositiveInt(body?.orgId);
    const planId = parsePositiveInt(body?.planId);
    if (!orgId || !planId) {
      return NextResponse.json({ error: "Invalid organization or plan" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: ADMIN_ONLY });
    if (orgAuth.error) return orgAuth.error;

    const result = await startPlanPurchase({
      orgId: orgAuth.orgId,
      planId,
      billing: body?.billing,
      userId: orgAuth.user?.id,
      customerEmail: orgAuth.user?.email,
      locale: body?.locale,
      origin: request.nextUrl.origin,
    });

    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error, fields: result.fields },
        { status: STATUS[result.error] ?? 400 },
      );
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error, "Failed to start plan purchase");
  }
}
