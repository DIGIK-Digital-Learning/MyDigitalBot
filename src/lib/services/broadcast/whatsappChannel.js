import { getOrganizationChannels } from "@/lib/repos/organizations/organizations.repo";
import { channelNotConnectedBody, hasChannel } from "@/lib/whatsapp/channel";

/*
 * Para as rotas que criam envios (#301): devolve o corpo da resposta 409 se
 * a organização ainda não tem o canal ligado (WhatsApp ou Teams, este também
 * sem o Tenant ID, #344), ou null se tem.
 *
 * Bloquear à entrada evita que fiquem envios, agendadas ou automações em
 * fila só para falharem mais tarde.
 */
export async function channelBlock(
  orgId,
  channel,
  { deps = { getOrganizationChannels } } = {},
) {
  if (channel !== "whatsapp" && channel !== "teams") return null;

  const organization = await deps.getOrganizationChannels(orgId);
  return hasChannel(organization, channel)
    ? null
    : channelNotConnectedBody(channel, organization);
}

export function whatsappChannelBlock(orgId, options) {
  return channelBlock(orgId, "whatsapp", options);
}
