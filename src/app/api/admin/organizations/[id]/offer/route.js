import { NextResponse } from "next/server";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import { createOffer } from "@/lib/services/plans/organizationOffers.service";

const STATUS = { ORG_NOT_FOUND: 404, OFFER_OPEN: 409 };

/*
 * Cria uma proposta à medida em rascunho (#332), só para a equipa DIGIK.
 * Corpo: { name, planId, amount: "450,00" (com IVA), limits: { users: 50 } }.
 */
export async function POST(req, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id } = await params;
    const orgId = parsePositiveInt(id);
    if (!orgId) {
      return NextResponse.json({ error: "Invalid organization" }, { status: 400 });
    }

    const input = (await req.json().catch(() => null)) ?? {};
    const result = await createOffer({ orgId, input, userId: auth.user?.id });

    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error },
        { status: STATUS[result.error] ?? 400 },
      );
    }
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err, "Failed to create offer");
  }
}
