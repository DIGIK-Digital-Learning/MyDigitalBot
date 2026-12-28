import { NextResponse } from "next/server";

import { handleApiError, jsonError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { isHttpRefusal } from "@/lib/http/httpErrors";
import { suggestMessageForOrg } from "@/lib/services/broadcast/suggestMessageForOrg";
import {
  SUGGESTION_KINDS,
  SUGGESTION_PROMPT_MAX_LENGTH,
  SUGGESTION_TEXT_MAX_LENGTH,
} from "@/lib/services/broadcast/suggestMessageText";

/**
 * Propõe o texto de uma mensagem com IA. Só o dono da organização pode
 * pedir; nada é enviado nem guardado.
 */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));

    const auth = await requireOwnedOrg(body?.orgId, { permission: [PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS] });
    if (auth.error) return auth.error;

    const kind = SUGGESTION_KINDS.includes(body?.kind) ? body.kind : "message";
    const prompt = String(body?.prompt || "").trim();
    const currentText = String(body?.currentText || "").trim();

    if (!prompt && !currentText) {
      return jsonError("Missing prompt", 400);
    }

    if (
      prompt.length > SUGGESTION_PROMPT_MAX_LENGTH ||
      currentText.length > SUGGESTION_TEXT_MAX_LENGTH * 4
    ) {
      return jsonError("Prompt too long", 400);
    }

    return NextResponse.json(await suggestMessageForOrg(auth, { kind, prompt, currentText }));
  } catch (err) {
    /* O handleApiError esconde a mensagem dos 5xx; esta (502) é para o ecrã. */
    if (isHttpRefusal(err)) return jsonError(err.message, err.status);
    return handleApiError(err, "Failed to suggest message text");
  }
}
