import { NextResponse } from "next/server";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import {
  cancelOffer,
  editOffer,
  renewOffer,
  sendOffer,
} from "@/lib/services/plans/organizationOffers.service";

const ACTIONS = new Map([
  ["edit", editOffer],
  ["send", sendOffer],
  ["renew", renewOffer],
  ["cancel", cancelOffer],
]);

/*
 * Muda uma proposta à medida (#332), só para a equipa DIGIK. Corpo:
 * { action: "edit" | "send" | "renew" | "cancel" }; o "edit" leva os campos.
 */
export async function PATCH(req, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id } = await params;
    const offerId = parsePositiveInt(id);
    const { action, ...input } = (await req.json().catch(() => null)) ?? {};
    const run = ACTIONS.get(action);
    if (!offerId || !run) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const result = await run({ offerId, input });
    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error },
        { status: result.error === "OFFER_CHANGED" ? 409 : 400 },
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "Failed to update offer");
  }
}
