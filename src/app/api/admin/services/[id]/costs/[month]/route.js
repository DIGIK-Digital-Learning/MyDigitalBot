export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { handleApiError, jsonError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import {
  clearServiceCost,
  saveServiceCost,
} from "@/lib/services/platform/platformServices.service";

/*
 * O custo de um serviço num mês («2026-12»), só para a equipa DIGIK (#361).
 * PUT { amount, source, originalAmount?, originalCurrency?, note? } regista ou
 * corrige; DELETE retira o valor. As duas ficam no registo das alterações.
 */
export async function PUT(request, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id, month } = await params;
    const serviceId = parsePositiveInt(id);
    if (!serviceId) return jsonError("Invalid service");

    const body = await request.json().catch(() => ({}));
    const item = await saveServiceCost(
      {
        serviceId,
        month,
        amount: body?.amount,
        source: body?.source,
        originalAmount: body?.originalAmount,
        originalCurrency: body?.originalCurrency,
        note: body?.note,
      },
      { userId: auth.user?.id },
    );
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    return handleApiError(error, "Failed to save service cost");
  }
}

export async function DELETE(_request, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id, month } = await params;
    const serviceId = parsePositiveInt(id);
    if (!serviceId) return jsonError("Invalid service");

    await clearServiceCost({ serviceId, month }, { userId: auth.user?.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Failed to clear service cost");
  }
}
