/*
 * Canal de WhatsApp de uma organização (#301).
 *
 * Uma organização registada pelo site começa sem canal: a DIGIK liga-lho
 * depois na Administração. Até lá está «à espera de ligação» e a app não
 * tenta enviar nada por WhatsApp. O Teams e o resto da app não dependem disto.
 *
 * Funções puras: servem ao servidor e ao browser.
 */

export const WHATSAPP_NOT_CONNECTED = "WHATSAPP_NOT_CONNECTED";

/* Um canal vazio ou só com espaços conta como «sem canal». */
export function normalizeChannelId(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function hasWhatsappChannel(organization) {
  return normalizeChannelId(organization?.channel_id) !== null;
}

/* Corpo da resposta 409 quando se tenta usar o WhatsApp sem canal ligado. */
export function whatsappNotConnectedBody() {
  return {
    error: "WhatsApp is not connected for this organization yet",
    code: WHATSAPP_NOT_CONNECTED,
  };
}
