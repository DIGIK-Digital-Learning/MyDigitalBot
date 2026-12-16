import { NextResponse } from "next/server";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import { connectOrganizationWhatsapp } from "@/lib/services/plans/platformAdmin.service";

const STATUS = {
  INVALID_CHANNEL: 400,
  INVALID_WABA: 400,
  CHANNEL_TAKEN: 409,
  ORG_NOT_FOUND: 404,
};

/* A DIGIK liga o WhatsApp de uma organização à espera (#301). */
export async function POST(req, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id } = await params;
    const orgId = parsePositiveInt(id);
    if (!orgId) {
      return NextResponse.json(
        { error: "Invalid organization" },
        { status: 400 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = await connectOrganizationWhatsapp({
      orgId,
      channelId: body?.channelId,
      wabaId: body?.wabaId,
      adminOrgId: auth.orgId,
    });

    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error },
        { status: STATUS[result.error] ?? 400 },
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "Failed to connect WhatsApp");
  }
}
