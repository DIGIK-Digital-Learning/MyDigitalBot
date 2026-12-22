import { getSupabaseAdminClient } from "@/lib/db/admin";

/*
 * Loja online: dados de faturação e compras de planos. Só o servidor lê e
 * escreve estas tabelas (service role); ver a migração
 * 20261219120000_plan_purchase.sql.
 */

const BILLING_COLUMNS =
  "company_name, vat_number, address, postal_code, city, region, country, vies_name, vies_checked_at, updated_at";

const PLAN_COLUMNS =
  "id, name, level, max_users, max_team_members, max_assistants, max_automations, max_daily_messages_per_channel, max_scheduled_messages, max_custom_user_types";

export async function listPurchasablePlans() {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan")
    .select(PLAN_COLUMNS)
    .eq("is_purchasable", true)
    .eq("is_public", true)
    .order("level", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function getPurchasablePlan(planId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan")
    .select(PLAN_COLUMNS)
    .eq("id", planId)
    .eq("is_purchasable", true)
    .eq("is_public", true)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getBillingProfile(orgId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_billing")
    .select(BILLING_COLUMNS)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function upsertBillingProfile(orgId, profile, { now = new Date() } = {}) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_billing")
    .upsert(
      { organization_id: orgId, ...profile, updated_at: now.toISOString() },
      { onConflict: "organization_id" },
    )
    .select(BILLING_COLUMNS)
    .single();

  if (error) throw error;
  return data;
}

const PURCHASE_COLUMNS =
  "id, organization_id, plan_id, status, provider, provider_ref, tax_treatment, currency, amount_cents, failure_reason, created_at, paid_at";

export async function insertPurchase({ orgId, planId, provider, requestedBy, billing, taxTreatment, currency, amountCents }) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .insert({
      organization_id: orgId,
      plan_id: planId,
      provider,
      requested_by: requestedBy ?? null,
      billing: billing ?? {},
      tax_treatment: taxTreatment,
      currency: currency ?? "EUR",
      amount_cents: amountCents ?? null,
    })
    .select(PURCHASE_COLUMNS)
    .single();

  if (error) throw error;
  return data;
}

export async function setPurchaseProviderRef(purchaseId, providerRef, { now = new Date() } = {}) {
  const sb = getSupabaseAdminClient();
  const { error } = await sb
    .from("plan_purchase")
    .update({ provider_ref: providerRef, updated_at: now.toISOString() })
    .eq("id", purchaseId);

  if (error) throw error;
}

export async function getPurchase(purchaseId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_COLUMNS)
    .eq("id", purchaseId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function findPurchaseByProviderRef(provider, providerRef) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_COLUMNS)
    .eq("provider", provider)
    .eq("provider_ref", providerRef)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/*
 * Passa uma compra de «pending» para outro estado, só se ainda estiver
 * «pending». Devolve a linha mudada, ou null se outro pedido já a mudou
 * (o Stripe repete os avisos: isto é o que evita mudar o plano duas vezes).
 */
export async function settlePendingPurchase(
  purchaseId,
  { status, failureReason = null, now = new Date() },
) {
  const sb = getSupabaseAdminClient();
  const patch = {
    status,
    updated_at: now.toISOString(),
    ...(status === "paid" ? { paid_at: now.toISOString() } : {}),
    ...(failureReason ? { failure_reason: String(failureReason).slice(0, 500) } : {}),
  };

  const { data, error } = await sb
    .from("plan_purchase")
    .update(patch)
    .eq("id", purchaseId)
    .eq("status", "pending")
    .select(PURCHASE_COLUMNS)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getLatestPurchase(orgId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_COLUMNS)
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}
