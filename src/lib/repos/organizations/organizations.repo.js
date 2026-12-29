import { getRepositoryReadClient } from "@/lib/db/readAccess";
import { getSupabaseAdminClient } from "@/lib/db/admin";
import { normalizeChannelId } from "@/lib/whatsapp/channel";
// /lib/repos/organizations.repo.js

/* O canal já está noutra organização (o webhook do Bird usa-o para a achar). */
function channelTakenError() {
  const error = new Error(
    "This messaging channel is already assigned to an organization",
  );
  error.status = 409;
  error.code = "CHANNEL_TAKEN";
  return error;
}

async function assertChannelFree(sb, channelId, { exceptOrgId = null } = {}) {
  let query = sb.from("organization").select("id").eq("channel_id", channelId);
  if (exceptOrgId) query = query.neq("id", exceptOrgId);

  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw error;
  if (data) throw channelTakenError();
}

/*
 * Cria uma organização. O canal de WhatsApp é opcional (#301): uma empresa
 * registada pelo site começa sem canal e fica «à espera de ligação».
 */
export async function createOrganization({
  name,
  ownerUserId,
  channelId = null,
}) {
  const sb = getSupabaseAdminClient();
  if (!name) {
    throw new Error("Organization name is required");
  }

  if (!ownerUserId) {
    throw new Error("Organization owner is required");
  }

  const channel = normalizeChannelId(channelId);
  if (channel) await assertChannelFree(sb, channel);

  const { data, error } = await sb
    .from("organization")
    .insert([
      {
        name,
        owner_user_id: ownerUserId,
        channel_id: channel,
      },
    ])
    .select()
    .single();

  /* A base de dados também recusa canais repetidos (índice único). */
  if (error?.code === "23505") throw channelTakenError();
  if (error) throw error;

  return data;
}

/*
 * A DIGIK liga (ou troca) o canal de WhatsApp de uma organização (#301).
 * O WABA é opcional: o cliente também o pode pôr nas Integrações.
 */
export async function setOrganizationWhatsappChannel(
  orgId,
  { channelId, wabaId },
) {
  const sb = getSupabaseAdminClient();
  const channel = normalizeChannelId(channelId);
  if (channel) await assertChannelFree(sb, channel, { exceptOrgId: orgId });

  const updates = { channel_id: channel };
  if (wabaId !== undefined) updates.waba_id = normalizeChannelId(wabaId);

  const { data, error } = await sb
    .from("organization")
    .update(updates)
    .eq("id", orgId)
    .select("id, name, channel_id, waba_id")
    .maybeSingle();

  if (error?.code === "23505") throw channelTakenError();
  if (error) throw error;
  return data;
}

/* Os canais de uma organização (#301): WhatsApp e Teams. */
export async function getOrganizationChannels(orgId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization")
    .select("channel_id, teams_enabled, teams_tenant_id")
    .eq("id", orgId)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}

/* A DIGIK liga (ou desliga) o Teams de uma organização (#301). */
export async function setOrganizationTeamsEnabled(orgId, enabled) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization")
    .update({ teams_enabled: Boolean(enabled) })
    .eq("id", orgId)
    .select("id, teams_enabled")
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getAllOrganization() {
  const sb = getRepositoryReadClient();
  const { data, error } = await sb
    .from("organization")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) throw error;

  return data || [];
}

export async function getOrganization(orgId) {
  const sb = getRepositoryReadClient();
  const { data, error } = await sb
    .from("organization")
    .select("*")
    .eq("id", orgId)
    .single();

  if (error) throw error;

  return data;
}

/* Só o nome, ou null se a organização não existir. */
export async function getOrganizationName(sb, orgId) {
  const { data, error } = await sb
    .from("organization")
    .select("name")
    .eq("id", orgId)
    .maybeSingle();

  if (error) throw error;
  return data?.name ?? null;
}

export async function getOrganizationByChannelId(channelId) {
  const sb = getRepositoryReadClient();
  if (!channelId) return null;

  const { data, error } = await sb
    .from("organization")
    .select("*")
    .eq("channel_id", channelId)
    .maybeSingle();

  if (error) throw error;

  return data;
}

export async function getOrganizationByTeamsTenantId(tenantId) {
  const sb = getRepositoryReadClient();
  const { data, error } = await sb
    .from("organization")
    .select("*")
    .eq("teams_tenant_id", tenantId)
    .maybeSingle();

  if (error) throw error;

  return data;
}

export async function getOrganizationBirdConfig(orgId) {
  const sb = getRepositoryReadClient();
  if (!orgId) {
    throw new Error("orgId is required");
  }

  const { data, error } = await sb
    .from("organization")
    .select("id, name, channel_id, waba_id, waba_namespace")
    .eq("id", orgId)
    .single();

  if (error) throw error;

  if (!data) {
    throw new Error(`Organization not found: ${orgId}`);
  }

  if (!data.channel_id) {
    throw new Error(
      `Organization ${orgId} does not have a channel_id configured`,
    );
  }

  return {
    organizationId: data.id,
    organizationName: data.name,
    channelId: data.channel_id,
    wabaId: data.waba_id,
    wabaNamespace: data.waba_namespace,
  };
}
/* =========================================================
   MENSAGEM DE ABERTURA WHATSAPP
   ========================================================= */

export async function getOrganizationOpeningBody(orgId) {
  const sb = getRepositoryReadClient();
  if (!orgId) {
    throw new Error("orgId is required");
  }

  const { data, error } = await sb
    .from("organization")
    .select("whatsapp_opening_body")
    .eq("id", orgId)
    .single();

  if (error) throw error;

  return data?.whatsapp_opening_body ?? null;
}

export async function updateOrganizationOpeningBody(orgId, body) {
  const sb = getSupabaseAdminClient();
  if (!orgId) {
    throw new Error("orgId is required");
  }

  const { data, error } = await sb
    .from("organization")
    .update({ whatsapp_opening_body: body })
    .eq("id", orgId)
    .select("whatsapp_opening_body")
    .single();

  if (error) throw error;

  return data?.whatsapp_opening_body ?? null;
}

/* Língua da organização (pt ou en), escolhida no topo do site. */
export async function updateOrganizationLocale(orgId, locale) {
  const sb = getSupabaseAdminClient();
  const { error } = await sb
    .from("organization")
    .update({ locale })
    .eq("id", orgId);

  if (error) throw error;
}
