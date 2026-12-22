import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";
import {
  getOpeningMessage,
  saveOpeningMessage,
} from "@/lib/services/organizations/openingMessage.service";
import {
  handleApiError,
  parsePositiveInt,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const rawOrgId = req.nextUrl.searchParams.get("orgId");
    const orgId = parsePositiveInt(rawOrgId);

    if (!orgId) {
      return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: [PERMISSIONS.SETTINGS_INTEGRATIONS, PERMISSIONS.SEND_WHATSAPP] });
    if (orgAuth.error) return orgAuth.error;

    return await withSessionReadAccess(orgAuth, async () => {
      const item = await getOpeningMessage(orgAuth.orgId);

      return NextResponse.json({ item });
    });
  } catch (err) {
    return handleApiError(err, "Failed to load opening message");
  }
}

export async function PUT(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const orgId = parsePositiveInt(body?.orgId);

    if (!orgId) {
      return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
    }

    if (typeof body?.body !== "string") {
      return NextResponse.json({ error: "body is required" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.SETTINGS_INTEGRATIONS });
    if (orgAuth.error) return orgAuth.error;

    const item = await saveOpeningMessage(orgAuth.orgId, body.body);
    return NextResponse.json({ ok: true, item });
  } catch (err) {
    return handleApiError(err, "Failed to save opening message");
  }
}
