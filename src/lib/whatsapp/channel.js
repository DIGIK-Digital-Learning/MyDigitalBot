/*
 * Canais de uma organização: WhatsApp e Teams (#301).
 *
 * Uma organização registada pelo site começa sem canais: a DIGIK liga o
 * WhatsApp (o canal do Bird) e o Teams na Administração. Até lá está «à
 * espera de ligação» e a app não tenta enviar nada por esse canal.
 *
 * Funções puras: servem ao servidor e ao browser.
 */

export const WHATSAPP_NOT_CONNECTED = "WHATSAPP_NOT_CONNECTED";
export const TEAMS_NOT_CONNECTED = "TEAMS_NOT_CONNECTED";

/* Um canal vazio ou só com espaços conta como «sem canal». */
export function normalizeChannelId(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function hasWhatsappChannel(organization) {
  return normalizeChannelId(organization?.channel_id) !== null;
}

/*
 * O Teams só fica indisponível quando a organização o tem desligado de
 * propósito. Sem a informação (por exemplo, numa leitura que não a pediu)
 * conta como ligado, como era até aqui.
 */
export function hasTeamsChannel(organization) {
  return organization?.teams_enabled !== false;
}

export function hasChannel(organization, channel) {
  if (channel === "whatsapp") return hasWhatsappChannel(organization);
  if (channel === "teams") return hasTeamsChannel(organization);
  return true;
}

/* Corpo da resposta 409 quando se tenta usar um canal ainda por ligar. */
export function channelNotConnectedBody(channel) {
  if (channel === "teams") {
    return {
      error: "Teams is not available for this organization yet",
      code: TEAMS_NOT_CONNECTED,
    };
  }
  return {
    error: "WhatsApp is not connected for this organization yet",
    code: WHATSAPP_NOT_CONNECTED,
  };
}

export function whatsappNotConnectedBody() {
  return channelNotConnectedBody("whatsapp");
}

export function isChannelNotConnectedCode(code) {
  return code === WHATSAPP_NOT_CONNECTED || code === TEAMS_NOT_CONNECTED;
}
