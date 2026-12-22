import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";
import { getQuestionReportDetail } from "@/lib/services/questions/questions.service";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const orgId = Number(searchParams.get("orgId"));
    const questionId = Number(searchParams.get("questionId"));

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.QUESTIONS_VIEW });
    if (orgAuth.error) return orgAuth.error;

    return await withSessionReadAccess(orgAuth, async () => {
      if (!Number.isInteger(questionId) || questionId <= 0) {
        return NextResponse.json(
          { error: "Missing required params" },
          { status: 400 },
        );
      }

      const result = await getQuestionReportDetail({
        orgId: orgAuth.orgId,
        questionId,
      });

      return NextResponse.json(result);
    });
  } catch (err) {
    return handleApiError(err, "Failed to load question report detail");
  }
}
