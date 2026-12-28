import { NextResponse } from "next/server";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import { changeOrganizationLimits } from "@/lib/services/plans/platformAdmin.service";

/*
 * Limites próprios de uma organização (#331), só para a equipa DIGIK.
 * Corpo: { limits: { assistants: 40, automations: null } }; null = volta ao
 * limite do plano, e o que não vier fica como está.
 */
export async function PATCH(req, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id } = await params;
    const orgId = parsePositiveInt(id);
    if (!orgId) {
      return NextResponse.json({ error: "Invalid organization" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const result = await changeOrganizationLimits({
      orgId,
      limits: body?.limits,
      adminOrgId: auth.orgId,
    });

    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error },
        { status: result.error === "ORG_NOT_FOUND" ? 404 : 400 },
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "Failed to update organization limits");
  }
}
