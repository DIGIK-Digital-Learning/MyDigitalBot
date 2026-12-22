import {
  getAssistantById,
  getAssistantsInOrg,
} from "@/lib/repos/assistants/assistants.repo";
import { assertAssistantBelongsToOrg } from "@/lib/auth/guards";
import { getSupabaseAdminClient } from "@/lib/db/admin";

export async function getAssistantFromUser(user, organization) {
  const admin = getSupabaseAdminClient();

  /*
   * If the user has an explicitly assigned
   * Assistant, verify that Assistant belongs
   * to the user's organization before using it.
   */
  if (user.assistant_id) {
    await assertAssistantBelongsToOrg(
      admin,
      organization.id,
      user.assistant_id,
    );

    const assistant = await getAssistantById(user.assistant_id);

    if (assistant) {
      return assistant;
    }
  }

  /*
   * Fallback to an Assistant from the same
   * organization.
   */
  const assistants = await getAssistantsInOrg(organization.id);

  if (!assistants?.length) {
    return null;
  }

  return assistants[0];
}
