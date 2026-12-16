import { getOrganizationChannelId } from "@/lib/repos/organizations.repo";
import { whatsappNotConnectedBody } from "@/lib/whatsapp/channel";

/*
 * Para as rotas que criam envios por WhatsApp (#301): devolve o corpo da
 * resposta 409 se a organização ainda não tem canal, ou null se tem.
 *
 * Bloquear à entrada evita que fiquem envios, agendadas ou automações em
 * fila só para falharem mais tarde.
 */
export async function whatsappChannelBlock(
  orgId,
  { deps = { getOrganizationChannelId } } = {},
) {
  const channelId = await deps.getOrganizationChannelId(orgId);
  return channelId ? null : whatsappNotConnectedBody();
}
