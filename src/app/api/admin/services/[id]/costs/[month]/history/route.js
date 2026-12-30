export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { handleApiError, jsonError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import { getServiceCostHistory } from "@/lib/services/platform/platformServices.service";

/* Quem mudou o custo de um mês e o que lá estava (#361), só para a DIGIK. */
export async function GET(_request, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id, month } = await params;
    const serviceId = parsePositiveInt(id);
    if (!serviceId) return jsonError("Invalid service");

    return NextResponse.json({
      ok: true,
      items: await getServiceCostHistory({ serviceId, month }),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load cost history");
  }
}
