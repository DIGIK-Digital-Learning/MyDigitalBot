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
export const TEAMS_TENANT_MISSING = "TEAMS_TENANT_MISSING";

/* Um canal vazio ou só com espaços conta como «sem canal». */
export function normalizeChannelId(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function hasWhatsappChannel(organization) {
  return normalizeChannelId(organization?.channel_id) !== null;
}

/* A DIGIK ainda não ligou o Teams desta organização, ou desligou-o. */
export function isTeamsDisabled(organization) {
  return organization?.teams_enabled === false;
}

/*
 * Falta o Tenant ID, o identificador da empresa na Microsoft (#344): sem ele o
 * bot não sabe de que organização são as pessoas. A base de dados devolve null
 * quando está vazio; `undefined` é uma leitura que não o pediu, e essa não
 * bloqueia nada. Quem verifica o canal tem de ler `teams_tenant_id`.
 */
export function isTeamsTenantMissing(organization) {
  if (!organization || organization.teams_tenant_id === undefined) return false;
  return normalizeChannelId(organization.teams_tenant_id) === null;
}

/* Ligado = Teams ativo e Tenant ID preenchido (#344). */
export function hasTeamsChannel(organization) {
  return !isTeamsDisabled(organization) && !isTeamsTenantMissing(organization);
}

export function hasChannel(organization, channel) {
  if (channel === "whatsapp") return hasWhatsappChannel(organization);
  if (channel === "teams") return hasTeamsChannel(organization);
  return true;
}

/*
 * Corpo da resposta 409 quando se tenta usar um canal ainda por ligar. No
 * Teams, a organização diz o motivo: por ligar pela DIGIK, ou sem Tenant ID,
 * que o próprio cliente preenche.
 */
export function channelNotConnectedBody(channel, organization) {
  if (channel === "teams") {
    if (!isTeamsDisabled(organization) && isTeamsTenantMissing(organization)) {
      return {
        error: "The Microsoft Teams Tenant ID is missing for this organization",
        code: TEAMS_TENANT_MISSING,
      };
    }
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

const PENDING_TEXT_KEYS = {
  [WHATSAPP_NOT_CONNECTED]: "Whatsapp",
  [TEAMS_NOT_CONNECTED]: "Teams",
  [TEAMS_TENANT_MISSING]: "TeamsTenant",
};

/*
 * Fim da chave dos textos em `ChannelPending` (errorTitle…, errorMessage…,
 * sendDisabled…) para um destes códigos, ou null se o erro é outro.
 */
export function channelPendingTextKey(code) {
  return PENDING_TEXT_KEYS[code] ?? null;
}
