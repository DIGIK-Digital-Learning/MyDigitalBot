export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, parsePositiveInt, requireOwnedOrg } from "@/lib/auth/guards";
import { ADMIN_ONLY } from "@/lib/auth/permissions";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import { isSimulatedPaymentAllowed } from "@/lib/billing/paymentProviders";
import { getPurchase } from "@/lib/repos/billing/billing.repo";
import {
  confirmPlanPurchase,
  failPlanPurchase,
} from "@/lib/services/billing/planPurchase.service";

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

    const purchase = await getPurchase(purchaseId);
    if (
      !purchase ||
      Number(purchase.organization_id) !== Number(orgAuth.orgId) ||
      purchase.provider !== "simulated"
    ) {
      return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
    }

    const result =
      outcome === "paid"
        ? await confirmPlanPurchase({ purchaseId })
        : await failPlanPurchase({ purchaseId }, { reason: "Pagamento de teste: falhado" });

    if (result.error) {
      return NextResponse.json({ error: result.error, code: result.error }, { status: 409 });
    }
    return NextResponse.json({ ok: true, status: result.purchase.status });
  } catch (error) {
    return handleApiError(error, "Failed to settle test payment");
  }
}
