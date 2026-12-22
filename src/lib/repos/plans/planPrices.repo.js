import { getSupabaseAdminClient } from "@/lib/db/admin";

/*
 * Preços dos planos (L1): o histórico em plan_price. Só o servidor lê e
 * escreve (service role); ver 20261219130000_plan_prices.sql.
 */

const PRICE_COLUMNS =
  "id, plan_id, amount_cents, currency, billing_interval, valid_from, created_at, created_by, note";

/* Os planos com id público (slug), com os limites que o site mostra. */
export async function listPublicPlansWithPrices() {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan")
    .select(
      `id, name, slug, level, is_featured, is_public, max_users, max_daily_messages_per_channel, prices:plan_price (${PRICE_COLUMNS})`,
    )
    .not("slug", "is", null)
    .order("level", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function listPricesForPlan(planId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_price")
    .select(PRICE_COLUMNS)
    .eq("plan_id", planId)
    .order("valid_from", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function insertPlanPrice({ planId, amountCents, validFrom, createdBy, note }) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_price")
    .insert({
      plan_id: planId,
      amount_cents: amountCents,
      valid_from: validFrom.toISOString(),
      created_by: createdBy ?? null,
      note: note ?? null,
    })
    .select(PRICE_COLUMNS)
    .single();

  if (error) throw error;
  return data;
}

export async function getPlanPrice(priceId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_price")
    .select(PRICE_COLUMNS)
    .eq("id", priceId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* Apaga um preço agendado, só se ainda não estiver em vigor. */
export async function deleteScheduledPlanPrice(priceId, { now = new Date() } = {}) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("plan_price")
    .delete()
    .eq("id", priceId)
    .gt("valid_from", now.toISOString())
    .select("id")
    .maybeSingle();

  if (error) throw error;
  return data;
}
