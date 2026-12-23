import {
  deleteScheduledPlanPrice,
  getPlanPrice,
  insertPlanPrice,
  listPricesForPlan,
  listPublicPlansWithPrices,
} from "@/lib/repos/plans/planPrices.repo";
import { getPlanById } from "@/lib/repos/plans/plans.repo";
import { isQuotePlan } from "@/lib/plans/quotePlans";

/*
 * Preços dos planos (L1, decidido a 18/12): vivem na base de dados, editam-se
 * na Administração, e o site e a loja leem-nos daqui. Cada mudança fica no
 * histórico e pode ser agendada. Em euros, por mês, COM IVA (23%); ver vat.js.
 */

/* Tag da cache das páginas do site que mostram preços (revalidateTag). */
export const PUBLIC_PLANS_TAG = "public-plans";

/* O máximo que se aceita para um plano: 100 000 €/mês (evita um zero a mais). */
const MAX_AMOUNT_CENTS = 10_000_000;

function byValidFromDesc(a, b) {
  return new Date(b.valid_from) - new Date(a.valid_from);
}

/* O preço em vigor agora: o de valid_from mais recente que já passou. */
export function currentPrice(prices = [], now = new Date()) {
  return (
    [...prices]
      .filter((price) => new Date(price.valid_from) <= now)
      .sort(byValidFromDesc)[0] ?? null
  );
}

/* O próximo preço agendado (o primeiro com valid_from no futuro). */
export function nextScheduledPrice(prices = [], now = new Date()) {
  return (
    [...prices]
      .filter((price) => new Date(price.valid_from) > now)
      .sort((a, b) => new Date(a.valid_from) - new Date(b.valid_from))[0] ?? null
  );
}

function priceView(price) {
  if (!price) return null;
  return {
    id: price.id,
    amountCents: price.amount_cents,
    currency: price.currency,
    validFrom: price.valid_from,
    createdAt: price.created_at,
    note: price.note ?? null,
  };
}

const defaultDeps = {
  listPublicPlansWithPrices,
  listPricesForPlan,
  insertPlanPrice,
  getPlanPrice,
  deleteScheduledPlanPrice,
  getPlanById,
};

/*
 * Os planos para o site: { slug, users, dailyMessages, priceCents, featured },
 * pelo preço em vigor. Só os públicos com slug. Um plano sob consulta sai
 * sempre sem preço, mesmo que haja um antigo no histórico.
 */
export async function getPublicPlanPrices({ now = new Date(), deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const plans = await d.listPublicPlansWithPrices();
  return plans
    .filter((plan) => plan.is_public)
    .map((plan) => {
      const price = isQuotePlan(plan.slug) ? null : currentPrice(plan.prices, now);
      return {
        slug: plan.slug,
        users: plan.max_users ?? null,
        dailyMessages: plan.max_daily_messages_per_channel ?? null,
        priceCents: price ? price.amount_cents : null,
        featured: Boolean(plan.is_featured),
      };
    });
}

/* O preço em vigor de um plano (para a loja cobrar). null se não tiver. */
export async function getCurrentPlanPrice(planId, { now = new Date(), deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  return currentPrice(await d.listPricesForPlan(planId), now);
}

/* Para a Administração: por plano, o preço em vigor, o agendado e o histórico. */
export async function getAdminPlanPrices({ now = new Date(), deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const plans = await d.listPublicPlansWithPrices();
  return plans.map((plan) => {
    const prices = [...(plan.prices || [])].sort(byValidFromDesc);
    const current = currentPrice(prices, now);
    return {
      planId: plan.id,
      name: plan.name,
      slug: plan.slug,
      quoteOnly: isQuotePlan(plan.slug),
      current: priceView(current),
      scheduled: prices
        .filter((price) => new Date(price.valid_from) > now)
        .sort((a, b) => new Date(a.valid_from) - new Date(b.valid_from))
        .map(priceView),
      history: prices
        .filter((price) => new Date(price.valid_from) <= now)
        .slice(0, 10)
        .map(priceView),
    };
  });
}

/*
 * Converte o que vem do ecrã («299», «299,90», 299.9) em cêntimos.
 * Devolve null se não for um valor válido.
 */
export function parseAmountToCents(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value * 100);
  }
  const text = String(value ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

/**
 * Grava um preço novo para um plano. `validFrom` vazio = já; no futuro =
 * agendado. Não se aceitam datas passadas (o histórico não se reescreve).
 * Devolve { price } ou { error }.
 */
export async function setPlanPrice({
  planId,
  amount,
  validFrom = null,
  note = null,
  userId = null,
  now = new Date(),
  deps = {},
}) {
  const d = { ...defaultDeps, ...deps };

  const plan = await d.getPlanById(planId);
  if (!plan) return { error: "PLAN_NOT_FOUND" };
  if (!plan.slug || isQuotePlan(plan.slug)) return { error: "PLAN_NOT_PRICED" };

  const amountCents = parseAmountToCents(amount);
  if (amountCents == null || amountCents > MAX_AMOUNT_CENTS) return { error: "INVALID_AMOUNT" };

  let start = now;
  if (validFrom) {
    start = new Date(validFrom);
    if (Number.isNaN(start.getTime())) return { error: "INVALID_DATE" };
    /* Um minuto de folga para o relógio do browser. */
    if (start.getTime() < now.getTime() - 60_000) return { error: "DATE_IN_PAST" };
    if (start < now) start = now;
  }

  const cleanNote = typeof note === "string" ? note.trim().slice(0, 200) || null : null;
  const price = await d.insertPlanPrice({
    planId: plan.id,
    amountCents,
    validFrom: start,
    createdBy: userId,
    note: cleanNote,
  });
  return { price: priceView(price), plan: { id: plan.id, name: plan.name } };
}

/** Cancela um preço agendado (que ainda não está em vigor). */
export async function cancelScheduledPlanPrice(priceId, { now = new Date(), deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const price = await d.getPlanPrice(priceId);
  if (!price) return { error: "PRICE_NOT_FOUND" };
  if (new Date(price.valid_from) <= now) return { error: "PRICE_ALREADY_ACTIVE" };
  const deleted = await d.deleteScheduledPlanPrice(priceId, { now });
  if (!deleted) return { error: "PRICE_ALREADY_ACTIVE" };
  return { ok: true, planId: price.plan_id };
}
