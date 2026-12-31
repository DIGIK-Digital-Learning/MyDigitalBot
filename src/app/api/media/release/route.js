export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { releaseBroadcastMedia } from "@/lib/services/media/broadcastMedia.service";

/*
 * Ficheiro tirado da mensagem antes de a enviar. Quem envia pode libertá-lo,
 * mesmo sem poder eliminar na Multimédia: só passam ficheiros que a própria
 * pessoa acabou de carregar e que nenhuma mensagem usa.
 */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));

    const orgAuth = await requireOwnedOrg(body?.orgId, {
      permission: [PERMISSIONS.MEDIA_EDIT, PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS],
    });
    if (orgAuth.error) return orgAuth.error;

    const released = await releaseBroadcastMedia(orgAuth.admin, orgAuth.orgId, {
      path: body?.path,
      userId: orgAuth.user.id,
    });

    return NextResponse.json({ released });
  } catch (error) {
    return handleApiError(error, "Failed to release media");
  }
}
