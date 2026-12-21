import { NextResponse } from "next/server";
import { requireOrgForAutomationRule } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  deleteAutomationRuleForOrg,
  updateAutomationRuleForOrg,
} from "@/lib/services/automations/automationRules.service";

export async function PATCH(req, { params }) {
  try {
    const { id } = await params;
    const body = await req.json();

    const orgAuth = await requireOrgForAutomationRule(id, { permission: PERMISSIONS.AUTOMATIONS_EDIT });
    if (orgAuth.error) return orgAuth.error;

    const updated = await updateAutomationRuleForOrg(orgAuth, body);

    return NextResponse.json(updated);
  } catch (error) {
    /* Recusa com corpo próprio (limite do plano, Demo, canal), do service. */
    if (error?.responseBody) {
      return NextResponse.json(error.responseBody, { status: error.status });
    }

    const status =
      error?.status || (error?.code === "INACTIVITY_RULE_CONFLICT" ? 409 : 500);

    return NextResponse.json(
      { error: error?.message || String(error) },
      { status },
    );
  }
}

export async function DELETE(_req, { params }) {
  try {
    const { id } = await params;

    const orgAuth = await requireOrgForAutomationRule(id, { permission: PERMISSIONS.AUTOMATIONS_EDIT });
    if (orgAuth.error) return orgAuth.error;

    await deleteAutomationRuleForOrg(orgAuth);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || String(error) },
      { status: 500 },
    );
  }
}
