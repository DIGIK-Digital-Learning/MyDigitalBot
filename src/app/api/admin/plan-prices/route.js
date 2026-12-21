export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import {
  PUBLIC_PLANS_TAG,
  getAdminPlanPrices,
  setPlanPrice,
} from "@/lib/services/plans/planPrices.service";

/*
 * Preços dos planos (L1), só para a equipa DIGIK (Administração).
 * GET: por plano, o preço em vigor, os agendados e o histórico.
 * POST { planId, amount, validFrom?, note? }: grava um preço novo (já ou
 * agendado) e manda o site refazer as páginas com preços.
 */
export async function GET() {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;
    return NextResponse.json({ ok: true, items: await getAdminPlanPrices() });
  } catch (error) {
    return handleApiError(error, "Failed to load plan prices");
  }
}

const STATUS = {
  PLAN_NOT_FOUND: 404,
  PLAN_NOT_PRICED: 400,
  INVALID_AMOUNT: 400,
  INVALID_DATE: 400,
  DATE_IN_PAST: 400,
};

export async function POST(request) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const planId = parsePositiveInt(body?.planId);
    if (!planId) return NextResponse.json({ error: "Invalid plan" }, { status: 400 });

    const result = await setPlanPrice({
      planId,
      amount: body?.amount,
      validFrom: body?.validFrom || null,
      note: body?.note,
      userId: auth.user?.id,
    });

    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error },
        { status: STATUS[result.error] ?? 400 },
      );
    }

    revalidateTag(PUBLIC_PLANS_TAG, "max");
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error, "Failed to save plan price");
  }
}
