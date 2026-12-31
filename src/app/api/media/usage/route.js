import { withSessionReadAccess } from "@/lib/db/readAccess";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { getMediaUsage } from "@/lib/services/media/broadcastMedia.service";

/* Espaço usado e limite, sem a lista: o envio pergunta antes de carregar. */
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);

    const orgAuth = await requireOwnedOrg(searchParams.get("orgId"), {
      permission: [PERMISSIONS.MEDIA_VIEW, PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS],
    });
    if (orgAuth.error) return orgAuth.error;

    return await withSessionReadAccess(orgAuth, async () =>
      NextResponse.json(await getMediaUsage(orgAuth.admin, orgAuth.orgId)),
    );
  } catch (error) {
    return handleApiError(error, "Failed to load media usage");
  }
}
