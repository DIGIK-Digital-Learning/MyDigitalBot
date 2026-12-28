/**
 * Sugestão de texto para uma organização: junta o nome dela ao pedido.
 */
import { throwHttpError } from "@/lib/http/httpErrors";
import { getOrganizationName } from "@/lib/repos/organizations/organizations.repo";

import { suggestMessageText } from "./suggestMessageText";

/* O nome só serve para o trocar por {{empresa}}: sem ele, propõe na mesma. */
async function readOrganizationName(orgAuth) {
  try {
    return (await getOrganizationName(orgAuth.admin, orgAuth.orgId)) || "";
  } catch (error) {
    console.warn("[Broadcast] organization name unavailable", error?.message);
    return "";
  }
}

export async function suggestMessageForOrg(orgAuth, { kind, prompt, currentText }) {
  const organizationName = await readOrganizationName(orgAuth);

  try {
    return await suggestMessageText({ organizationName, kind, prompt, currentText });
  } catch (error) {
    console.error("[Broadcast] text suggestion failed", error?.message);
    return throwHttpError("Suggestion failed", 502);
  }
}
