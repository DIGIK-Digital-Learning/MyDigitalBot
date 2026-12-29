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

export async function insertPurchase({ orgId, planId, provider, requestedBy, customerEmail, billing, taxTreatment, currency, amountCents }) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .insert({
      organization_id: orgId,
      plan_id: planId,
      provider,
      requested_by: requestedBy ?? null,
      customer_email: customerEmail ? String(customerEmail).trim().toLowerCase() : null,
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

/*
 * Colunas da subscrição (migração 20261223120000_plan_subscription.sql).
 * Só as funções que confirmam, terminam ou renovam uma compra as leem: a
 * página «Plano e pagamento» e o começo da compra usam PURCHASE_COLUMNS.
 */
const PURCHASE_SETTLE_COLUMNS = `${PURCHASE_COLUMNS}, provider_subscription_id, plan_applied_at, ended_at`;

export async function getPurchase(purchaseId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_SETTLE_COLUMNS)
    .eq("id", purchaseId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function findPurchaseByProviderRef(provider, providerRef) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_SETTLE_COLUMNS)
    .eq("provider", provider)
    .eq("provider_ref", providerRef)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/*
 * A compra paga mais recente feita com este email (para a Gestix). O email
 * grava-se em minúsculas; a procura também. Âmbito: todas as organizações,
 * porque quem pergunta é a Gestix, não um membro.
 */
export async function findLatestPaidPurchaseByEmail(email) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_SETTLE_COLUMNS)
    .eq("customer_email", String(email).trim().toLowerCase())
    .eq("status", "paid")
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* A compra de uma subscrição do fornecedor (ex.: sub_… do Stripe). */
export async function findPurchaseBySubscription(provider, subscriptionId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_SETTLE_COLUMNS)
    .eq("provider", provider)
    .eq("provider_subscription_id", subscriptionId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/*
 * As compras de uma organização que mudaram o plano e ainda não terminaram,
 * da mais recente para a mais antiga. A primeira é a compra em vigor; as
 * outras foram substituídas e falta terminá-las.
 */
export async function listOpenPurchases(orgId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .select(PURCHASE_SETTLE_COLUMNS)
    .eq("organization_id", orgId)
    .eq("status", "paid")
    .not("plan_applied_at", "is", null)
    .is("ended_at", null)
    .order("plan_applied_at", { ascending: false })
    .order("id", { ascending: false });

  if (error) throw error;
  return data || [];
}

/*
 * Regista que o plano da organização já mudou por causa desta compra, só se
 * ainda não estava registado. Devolve a linha mudada, ou null se outro
 * pedido já o fez.
 */
export async function markPurchasePlanApplied(
  purchaseId,
  { subscriptionId = null, now = new Date() } = {},
) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .update({
      plan_applied_at: now.toISOString(),
      updated_at: now.toISOString(),
      ...(subscriptionId ? { provider_subscription_id: subscriptionId } : {}),
    })
    .eq("id", purchaseId)
    .is("plan_applied_at", null)
    .select(PURCHASE_SETTLE_COLUMNS)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* A compra deixou de estar em vigor (subscrição terminada ou troca de plano). */
export async function markPurchaseEnded(purchaseId, { now = new Date() } = {}) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_purchase")
    .update({ ended_at: now.toISOString(), updated_at: now.toISOString() })
    .eq("id", purchaseId)
    .is("ended_at", null)
    .select(PURCHASE_SETTLE_COLUMNS)
    .maybeSingle();

  if (error) throw error;
  return data;
}

const PAYMENT_COLUMNS =
  "id, purchase_id, organization_id, provider, provider_invoice_id, billing_reason, currency, amount_cents, period_start, period_end, paid_at";

/*
 * Grava um pagamento de uma subscrição (o primeiro ou uma renovação). Uma
 * fatura do fornecedor só entra uma vez: devolve a linha nova, ou null se
 * já existia (o Stripe repete os avisos).
 */
export async function insertPlanPayment({
  purchaseId,
  orgId,
  provider,
  providerInvoiceId,
  billingReason = null,
  currency = "EUR",
  amountCents,
  periodStart = null,
  periodEnd = null,
  paidAt = new Date(),
}) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_payment")
    .upsert(
      {
        purchase_id: purchaseId,
        organization_id: orgId,
        provider,
        provider_invoice_id: providerInvoiceId,
        billing_reason: billingReason,
        currency,
        amount_cents: amountCents,
        period_start: periodStart ? periodStart.toISOString() : null,
        period_end: periodEnd ? periodEnd.toISOString() : null,
        paid_at: paidAt.toISOString(),
      },
      { onConflict: "provider,provider_invoice_id", ignoreDuplicates: true },
    )
    .select(PAYMENT_COLUMNS)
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
  { status, failureReason = null, subscriptionId = null, now = new Date() },
) {
  const sb = getSupabaseAdminClient();
  const patch = {
    status,
    updated_at: now.toISOString(),
    ...(status === "paid" ? { paid_at: now.toISOString() } : {}),
    ...(status === "paid" && subscriptionId ? { provider_subscription_id: subscriptionId } : {}),
    ...(failureReason ? { failure_reason: String(failureReason).slice(0, 500) } : {}),
  };

  const { data, error } = await sb
    .from("plan_purchase")
    .update(patch)
    .eq("id", purchaseId)
    .eq("status", "pending")
    .select(PURCHASE_SETTLE_COLUMNS)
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
