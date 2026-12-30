import { getRepositoryReadClient } from "@/lib/db/readAccess";

/*
 * O antigo interruptor das sequências (#149), que deixou de existir na #356.
 * Era um só para o WhatsApp e o Teams, guardado na linha do WhatsApp, e já
 * ninguém o muda: serve só para saber quem o tinha desligado e desde quando.
 */
export async function getOldSequencesSwitch(organizationId) {
  const sb = getRepositoryReadClient();
  if (!organizationId) {
    throw new Error("organizationId is required");
  }

  const { data, error } = await sb
    .from("organization_messaging_feature")
    .select("read_chains_enabled, updated_at")
    .eq("organization_id", organizationId)
    .eq("channel", "whatsapp")
    .maybeSingle();

  if (error) throw error;

  return data ?? null;
}
