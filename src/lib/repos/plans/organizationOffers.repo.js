import { getSupabaseAdminClient } from "@/lib/db/admin";

/* Propostas de planos à medida (#332). Só o servidor (service role). */

const OFFER_COLUMNS =
  "id, organization_id, plan_id, name, limits, amount_cents, currency, status, sent_at, expires_at, paid_at, created_at";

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
