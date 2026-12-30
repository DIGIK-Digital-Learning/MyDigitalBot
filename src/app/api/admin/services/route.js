export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import {
  createPlatformService,
  getPlatformServices,
} from "@/lib/services/platform/platformServices.service";

/*
 * Serviços que a aplicação usa (#361), só para a equipa DIGIK.
 * GET: a lista. POST { name, purpose?, planName?, ownerName?, panelUrl?,
 * notes?, isActive? }: acrescenta um.
 */
export async function GET() {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;
    return NextResponse.json({ ok: true, items: await getPlatformServices() });
  } catch (error) {
    return handleApiError(error, "Failed to load services");
  }
}

export async function POST(request) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const item = await createPlatformService(body ?? {}, { userId: auth.user?.id });
    return NextResponse.json({ ok: true, item }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Failed to create service");
  }
}
