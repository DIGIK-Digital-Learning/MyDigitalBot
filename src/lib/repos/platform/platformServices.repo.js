import { getSupabaseAdminClient } from "@/lib/db/admin";

/*
 * Serviços que a aplicação usa e o custo de cada mês (#361). Só o servidor lê
 * e escreve (service role); ver 20261230120000_platform_services.sql e
 * 20261230130000_platform_service_free_plan.sql.
 */

const SERVICE_COLUMNS =
  "id, name, purpose, plan_name, is_active, owner_name, panel_url, notes, free_from, paid_from, created_at, updated_at, updated_by";

const COST_COLUMNS =
  "service_id, month, amount_cents, source, original_amount_cents, original_currency, note, updated_at, updated_by";

export async function listPlatformServices() {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("platform_service")
    .select(SERVICE_COLUMNS)
    .order("id", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function insertPlatformService(row) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("platform_service")
    .insert(row)
    .select(SERVICE_COLUMNS)
    .single();

  if (error) throw error;
  return data;
}

/* Devolve null se o serviço não existir. */
export async function updatePlatformService(serviceId, patch) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("platform_service")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", serviceId)
    .select(SERVICE_COLUMNS)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* Devolve null se o serviço não existir. */
export async function deletePlatformService(serviceId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("platform_service")
    .delete()
    .eq("id", serviceId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  return data;
}

/* `from` e `to` são dias 1 («2026-12-01»), os dois incluídos. */
export async function listServiceCosts({ from, to }) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("platform_service_cost")
    .select(COST_COLUMNS)
    .gte("month", from)
    .lte("month", to)
    .order("month", { ascending: true })
    .order("service_id", { ascending: true });

  if (error) throw error;
  return data || [];
}

/*
 * Grava o custo e o registo da alteração na mesma transação. Sem amountCents,
 * apaga o valor. Devolve a linha que ficou, ou null.
 */
export async function setServiceCost({
  serviceId,
  month,
  amountCents = null,
  source = null,
  originalAmountCents = null,
  originalCurrency = null,
  note = null,
  userId = null,
}) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb.rpc("set_platform_service_cost", {
    p_service_id: serviceId,
    p_month: month,
    p_amount_cents: amountCents,
    p_source: source,
    p_original_amount_cents: originalAmountCents,
    p_original_currency: originalCurrency,
    p_note: note,
    p_user_id: userId,
  });

  if (error) throw error;
  return data ?? null;
}

export async function listServiceCostChanges({ serviceId, month }) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("platform_service_cost_change")
    .select("id, old_value, new_value, changed_at, changed_by")
    .eq("service_id", serviceId)
    .eq("month", month)
    .order("id", { ascending: false })
    .limit(50);

  if (error) throw error;
  return data || [];
}
