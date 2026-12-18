export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import {
  PUBLIC_PLANS_TAG,
  cancelScheduledPlanPrice,
} from "@/lib/services/plans/planPrices.service";

/* Cancela um preço agendado que ainda não entrou em vigor (só equipa DIGIK). */
export async function DELETE(_request, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { priceId } = await params;
    const id = parsePositiveInt(priceId);
    if (!id) return NextResponse.json({ error: "Invalid price" }, { status: 400 });

    const result = await cancelScheduledPlanPrice(id);
    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error },
        { status: result.error === "PRICE_NOT_FOUND" ? 404 : 409 },
      );
    }

    revalidateTag(PUBLIC_PLANS_TAG, "max");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Failed to cancel plan price");
  }
}
