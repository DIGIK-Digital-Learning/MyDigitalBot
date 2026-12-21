export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, parsePositiveInt, requireOwnedOrg } from "@/lib/auth/guards";
import { ADMIN_ONLY } from "@/lib/auth/permissions";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import { isSimulatedPaymentAllowed } from "@/lib/billing/paymentProviders";
import { settleSimulatedPurchase } from "@/lib/services/billing/planPurchase.service";

/*
 * Pagamento de teste (fornecedor «simulated»): faz de conta que o
 * fornecedor avisou a app. Nunca existe na produção da Vercel. Com o Stripe,
 * este papel é do webhook (ver docs/PAGAMENTOS-stripe.md).
 */
export async function POST(request) {
  try {
    if (!isStoreEnabled() || !isSimulatedPaymentAllowed()) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const orgId = parsePositiveInt(body?.orgId);
    const purchaseId = parsePositiveInt(body?.purchaseId);
    const outcome = body?.outcome;
    if (!orgId || !purchaseId || !["paid", "failed"].includes(outcome)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: ADMIN_ONLY });
    if (orgAuth.error) return orgAuth.error;

    const result = await settleSimulatedPurchase({
      orgId: orgAuth.orgId,
      purchaseId,
      outcome,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error, code: result.error }, { status: 409 });
    }
    return NextResponse.json({ ok: true, status: result.purchase.status });
  } catch (error) {
    return handleApiError(error, "Failed to settle test payment");
  }
}
