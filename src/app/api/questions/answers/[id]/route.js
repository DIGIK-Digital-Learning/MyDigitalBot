import { NextResponse } from "next/server";
import { correctAnswerVerdict } from "@/lib/services/questions/questions.service";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

/**
 * Correção manual do veredicto de uma resposta a pergunta aberta. Um valor
 * nulo volta ao veredicto da IA. Corrigir também tira a resposta da lista
 * de revisão.
 */
export async function PATCH(req, { params }) {
  try {
    const { id } = await params;
    const answerId = Number(id);
    const body = await req.json().catch(() => ({}));

    const orgAuth = await requireOwnedOrg(body?.orgId, { permission: PERMISSIONS.QUESTIONS_REVIEW });
    if (orgAuth.error) return orgAuth.error;

    if (!Number.isInteger(answerId) || answerId <= 0) {
      return NextResponse.json({ error: "Invalid answer id" }, { status: 400 });
    }

    const item = await correctAnswerVerdict({
      answerId,
      orgId: orgAuth.orgId,
      adminVerdict: body?.adminVerdict ?? null,
    });

    return NextResponse.json({ ok: true, item });
  } catch (err) {
    return handleApiError(err, "Failed to update the answer verdict");
  }
}
