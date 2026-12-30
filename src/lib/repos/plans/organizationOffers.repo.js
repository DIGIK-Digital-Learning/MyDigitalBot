import { getSupabaseAdminClient } from "@/lib/db/admin";

/* Propostas de planos à medida (#332). Só o servidor (service role). */

const OFFER_COLUMNS =
  "id, organization_id, plan_id, name, limits, amount_cents, currency, status, sent_at, expires_at, paid_at, accepted_at, created_at";

/* A proposta mais recente de cada organização: `Map` por organização. */
export async function latestOffersByOrg() {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_offer")
    .select(OFFER_COLUMNS)
    .order("id", { ascending: true });

  if (error) throw error;
  return new Map((data || []).map((row) => [row.organization_id, row]));
}

/* Cria um rascunho. Já havendo uma em aberto, falha com code OFFER_OPEN. */
export async function insertOffer(orgId, fields, { createdBy }) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_offer")
    .insert({ organization_id: orgId, created_by: createdBy ?? null, ...fields })
    .select(OFFER_COLUMNS)
    .single();

  if (error?.code === "23505") {
    throw Object.assign(new Error("OFFER_OPEN"), { code: "OFFER_OPEN" });
  }
  if (error) throw error;
  return data;
}

/*
 * Muda uma proposta só se ainda estiver num destes estados. Devolve null se
 * não existir ou já tiver mudado (outra pessoa, ou o cliente a pagar).
 */
export async function updateOfferIn(offerId, statuses, patch, { now }) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_offer")
    .update({ ...patch, updated_at: now.toISOString() })
    .eq("id", offerId)
    .in("status", statuses)
    .select(OFFER_COLUMNS)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* A proposta mais recente de uma organização, ou null. */
export async function latestOfferOfOrg(orgId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_offer")
    .select(OFFER_COLUMNS)
    .eq("organization_id", orgId)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* Todas as propostas de uma organização (#358), da mais recente para a mais antiga. */
export async function listOffersOfOrg(orgId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_offer")
    .select(`${OFFER_COLUMNS}, updated_at`)
    .eq("organization_id", orgId)
    .order("id", { ascending: false });

  if (error) throw error;
  return data || [];
}

/*
 * O cliente aceita a proposta que está a ver (#333). Só uma enviada, dentro do
 * prazo, desta organização e ainda por aceitar; senão devolve null.
 */
export async function acceptSentOffer({ orgId, offerId, userId, now }) {
  const sb = getSupabaseAdminClient();
  const at = now.toISOString();
  const { data, error } = await sb
    .from("organization_offer")
    .update({ accepted_at: at, accepted_by: userId ?? null, updated_at: at })
    .eq("id", offerId)
    .eq("organization_id", orgId)
    .eq("status", "sent")
    .is("accepted_at", null)
    .gt("expires_at", at)
    .select(OFFER_COLUMNS)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* Nome, língua e dono da organização, para os emails da proposta. */
export async function getOfferOrganization(orgId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization")
    .select("id, name, locale, owner_user_id")
    .eq("id", orgId)
    .single();

  if (error) throw error;
  return data;
}
