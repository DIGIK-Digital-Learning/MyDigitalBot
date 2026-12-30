export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { handleApiError, jsonError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import {
  editPlatformService,
  removePlatformService,
} from "@/lib/services/platform/platformServices.service";

/*
 * Um serviço (#361), só para a equipa DIGIK. PATCH muda os campos enviados.
 * DELETE só apaga um serviço sem custos; com custos responde 409.
 */
export async function PATCH(request, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const serviceId = parsePositiveInt((await params).id);
    if (!serviceId) return jsonError("Invalid service");

    const body = await request.json().catch(() => ({}));
    const item = await editPlatformService(serviceId, body ?? {}, { userId: auth.user?.id });
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    return handleApiError(error, "Failed to update service");
  }
}

export async function DELETE(_request, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const serviceId = parsePositiveInt((await params).id);
    if (!serviceId) return jsonError("Invalid service");

    await removePlatformService(serviceId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Failed to delete service");
  }
}
