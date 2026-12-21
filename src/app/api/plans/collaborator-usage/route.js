import { NextResponse } from "next/server";

import {
  handleApiError,
  parsePositiveInt,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { getCollaboratorWeeklyReport } from "@/lib/services/plans/collaboratorWeeklyLimit";

/**
 * Quantas mensagens cada colaborador já usou esta semana, por canal, para a
 * página de Utilizadores ("WhatsApp 37 / 100"). Só o dono da organização as
 * vê; o colaborador nunca vê números.
 */
export async function GET(req) {
  try {
    const orgId = parsePositiveInt(new URL(req.url).searchParams.get("orgId"));

    if (!orgId) {
      return NextResponse.json(
        { error: "Invalid organization id" },
        { status: 400 },
      );
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.USERS_VIEW });
    if (orgAuth.error) return orgAuth.error;

    const report = await getCollaboratorWeeklyReport(orgAuth.orgId);

    return NextResponse.json(report);
  } catch (err) {
    return handleApiError(err, "Failed to load collaborator weekly usage");
  }
}
