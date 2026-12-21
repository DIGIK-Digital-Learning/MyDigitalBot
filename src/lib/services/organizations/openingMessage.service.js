/**
 * Mensagem de abertura do WhatsApp (Definições → Integrações).
 *
 * O texto fixo (intro, fim e botão) vem do template aprovado pela Meta; a
 * organização só escolhe o corpo. Os erros são lançados com status HTTP
 * (throwHttpError) e a route traduz com handleApiError.
 */
import { throwHttpError } from "@/lib/http/httpErrors";
import {
  getOrganizationOpeningBody,
  updateOrganizationOpeningBody,
} from "@/lib/repos/organizations/organizations.repo";
import {
  DEFAULT_OPENING_BODY,
  OPENING_BODY_MAX_LENGTH,
  OPENING_TEMPLATE_BUTTON,
  OPENING_TEMPLATE_INTRO,
  OPENING_TEMPLATE_OUTRO,
  resolveOpeningBody,
  sanitizeOpeningBody,
} from "@/lib/whatsapp/openingTemplate";

function toOpeningMessage(storedBody) {
  return {
    body: resolveOpeningBody(storedBody),
    isDefault: !sanitizeOpeningBody(storedBody),
    defaultBody: DEFAULT_OPENING_BODY,
    intro: OPENING_TEMPLATE_INTRO,
    outro: OPENING_TEMPLATE_OUTRO,
    button: OPENING_TEMPLATE_BUTTON,
    maxLength: OPENING_BODY_MAX_LENGTH,
  };
}

export async function getOpeningMessage(orgId) {
  return toOpeningMessage(await getOrganizationOpeningBody(orgId));
}

export async function saveOpeningMessage(orgId, rawBody) {
  const clean = sanitizeOpeningBody(rawBody);

  if (!clean) {
    throwHttpError("The opening message body cannot be empty", 400);
  }

  if (clean.length > OPENING_BODY_MAX_LENGTH) {
    throwHttpError(
      `The opening message body must have at most ${OPENING_BODY_MAX_LENGTH} characters`,
      400,
    );
  }

  return toOpeningMessage(await updateOrganizationOpeningBody(orgId, clean));
}
