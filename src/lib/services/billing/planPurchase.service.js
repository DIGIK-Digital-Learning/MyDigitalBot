import {
  findPurchaseByProviderRef,
  getBillingProfile,
  getLatestPurchase,
  getPurchasablePlan,
  getPurchase,
  insertPurchase,
  listPurchasablePlans,
  markPurchasePlanApplied,
  setPurchaseProviderRef,
  settlePendingPurchase,
  upsertBillingProfile,
} from "@/lib/repos/billing/billing.repo";
import {
  getOrganizationPlan,
  getPlanById,
  getPlanByName,
  setOrganizationPlan,
  setOrganizationPlanStart,
} from "@/lib/repos/plans/plans.repo";
import { planExpiresAt } from "@/lib/services/plans/planLimits";
import { taxTreatment, validateBillingProfile } from "@/lib/billing/billingProfile";
import { isEuCountry } from "@/lib/billing/countries";
import { checkEuVatNumber } from "@/lib/billing/vies";
import { getCurrentPlanPrice } from "@/lib/services/plans/planPrices.service";
import { chargeFor } from "@/lib/billing/vat";
import { getPaymentProvider } from "@/lib/billing/paymentProviders";
import { recordSystemAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { throwHttpError } from "@/lib/http/httpErrors";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";

/*
 * Loja online: «Plano e pagamento» (Ativar plano).
 *
 * O caminho de uma compra:
 *   1. startPlanPurchase: grava os dados de faturação e uma compra
 *      «pending», e pede ao fornecedor de pagamento o link para pagar.
 *   2. O cliente paga no fornecedor (hoje o simulado; depois o Stripe).
 *   3. O fornecedor avisa a app (webhook) e esta chama confirmPlanPurchase
 *      (muda o plano) ou failPlanPurchase (fica tudo como estava).
 *   4. Se uma subscrição acabar (cancelada, renovação falhada), o webhook
 *      chama endPurchasedPlan.
 *
 * As funções de 3 e 4 podem ser chamadas várias vezes para o mesmo
 * pagamento sem fazer nada a dobrar.
 */

const DEMO_PLAN_NAME = "Demo";

/* Cobra-se só em euros, a todos os países (decidido a 18/12). */
export const CURRENCY = "EUR";

const defaultDeps = {
  findPurchaseByProviderRef,
  getBillingProfile,
  getLatestPurchase,
  getPurchasablePlan,
  getPurchase,
  insertPurchase,
  listPurchasablePlans,
  markPurchasePlanApplied,
  setPurchaseProviderRef,
  settlePendingPurchase,
  upsertBillingProfile,
  getOrganizationPlan,
  getPlanById,
  getPlanByName,
  setOrganizationPlan,
  setOrganizationPlanStart,
  getPaymentProvider,
  recordSystemAuditEvent,
  checkEuVatNumber,
  getCurrentPlanPrice,
};

function planView(plan, priceCents = null) {
  if (!plan) return null;
  return {
    id: plan.id,
    name: plan.name,
    level: plan.level,
    /* Preço em vigor, com IVA (Administração → Preços dos planos). */
    priceCents,
    limits: {
      users: plan.max_users ?? null,
      teamMembers: plan.max_team_members ?? null,
      assistants: plan.max_assistants ?? null,
      automations: plan.max_automations ?? null,
      dailyMessagesPerChannel: plan.max_daily_messages_per_channel ?? null,
      scheduledMessages: plan.max_scheduled_messages ?? null,
      customUserTypes: plan.max_custom_user_types ?? null,
    },
  };
}

function purchaseView(purchase) {
  if (!purchase) return null;
  return {
    id: purchase.id,
    planId: purchase.plan_id,
    status: purchase.status,
    createdAt: purchase.created_at,
    paidAt: purchase.paid_at,
  };
}

/* O que a página «Plano e pagamento» mostra. */
export async function getBillingOverview(orgId, { now = new Date(), deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const [org, plans, billing, latest] = await Promise.all([
    d.getOrganizationPlan(orgId),
    d.listPurchasablePlans(),
    d.getBillingProfile(orgId),
    d.getLatestPurchase(orgId),
  ]);

  const prices = await Promise.all(plans.map((plan) => d.getCurrentPlanPrice(plan.id)));
  const currentPlan = org?.plan ?? null;
  const expiresAt = planExpiresAt(org?.plan_started_at, currentPlan?.duration_days);

  return {
    currentPlan: currentPlan
      ? {
          id: currentPlan.id,
          name: currentPlan.name,
          expiresAt: expiresAt ? expiresAt.toISOString() : null,
          expired: Boolean(expiresAt && expiresAt <= now),
        }
      : null,
    plans: plans.map((plan, i) => planView(plan, prices[i]?.amount_cents ?? null)),
    billing: billing ?? null,
    latestPurchase: purchaseView(latest),
  };
}

/**
 * Começa a compra de um plano. Devolve { purchaseId, redirectUrl } ou
 * { error, fields? }.
 */
export async function startPlanPurchase({
  orgId,
  planId,
  billing: billingInput,
  userId,
  customerEmail,
  locale = "pt",
  origin,
  deps = {},
}) {
  const d = { ...defaultDeps, ...deps };

  const plan = await d.getPurchasablePlan(planId);
  if (!plan) return { error: "PLAN_NOT_PURCHASABLE" };

  const org = await d.getOrganizationPlan(orgId);
  if (!org) return { error: "ORG_NOT_FOUND" };
  if (Number(org.plan?.id) === Number(plan.id) && !org.plan?.duration_days) {
    return { error: "PLAN_ALREADY_ACTIVE" };
  }

  /* O preço em vigor (Administração → Preços dos planos) é o que se cobra. */
  const price = await d.getCurrentPlanPrice(plan.id);
  if (!price) return { error: "PLAN_PRICE_MISSING" };

  const checked = validateBillingProfile(billingInput);
  if (checked.errors) return { error: "INVALID_BILLING", fields: checked.errors };

  const { provider, error: providerError } = d.getPaymentProvider();
  if (providerError) return { error: providerError };

  /* Empresa noutro país da UE: o NIF europeu tem de existir no VIES (autoliquidação). */
  const profile = { ...checked.profile, vies_name: null, vies_checked_at: null };
  if (profile.country !== "PT" && isEuCountry(profile.country)) {
    const vies = await d.checkEuVatNumber(profile.country, profile.vat_number);
    if (vies.unavailable) return { error: "VIES_UNAVAILABLE" };
    if (!vies.valid) return { error: "INVALID_BILLING", fields: { vat_number: "notInVies" } };
    profile.vies_name = vies.name;
    profile.vies_checked_at = new Date().toISOString();
  }

  const tax = taxTreatment(profile);
  /* O preço está com IVA; em Portugal cobra-se assim, fora de Portugal sem IVA. */
  const charge = chargeFor(price.amount_cents, tax);
  const billing = await d.upsertBillingProfile(orgId, profile);

  const purchase = await d.insertPurchase({
    orgId,
    planId: plan.id,
    provider: provider.name,
    requestedBy: userId,
    customerEmail,
    billing: profile,
    taxTreatment: tax,
    currency: CURRENCY,
    amountCents: charge.amountCents,
  });

  const lang = locale === "en" ? "en" : "pt";
  const prefix = lang === "en" ? "/en" : "";
  const base = origin ? origin.replace(/\/$/, "") : "";

  const checkout = await provider.createCheckout({
    purchase,
    plan,
    billing,
    taxTreatment: tax,
    currency: CURRENCY,
    amountCents: charge.amountCents,
    netCents: charge.netCents,
    vatCents: charge.vatCents,
    vatRate: charge.vatRate,
    customerEmail,
    locale: lang,
    successUrl: `${base}${prefix}/settings/plan?purchase=${purchase.id}&result=success`,
    cancelUrl: `${base}${prefix}/settings/plan?purchase=${purchase.id}&result=canceled`,
  });

  if (checkout?.providerRef) {
    await d.setPurchaseProviderRef(purchase.id, checkout.providerRef);
  }

  return { purchaseId: purchase.id, redirectUrl: checkout.redirectUrl };
}

/* Encontra a compra pelo id da app ou pelo id do pagamento no fornecedor. */
async function resolvePurchase(ref, d) {
  if (ref?.purchaseId != null) return d.getPurchase(ref.purchaseId);
  if (ref?.provider && ref?.providerRef) {
    return d.findPurchaseByProviderRef(ref.provider, ref.providerRef);
  }
  return null;
}

/**
 * Pagamento confirmado: a compra fica «paid» e a organização passa para o
 * plano comprado. `ref` = { purchaseId } ou { provider, providerRef }.
 * `subscriptionId`: o id da subscrição no fornecedor, se houver.
 * Devolve { ok, alreadySettled?, resumed?, purchase } ou { error }.
 *
 * Três passos, por esta ordem: marcar a compra como paga, mudar o plano e
 * registar que o plano mudou (plan_applied_at). Se a app falhar depois do
 * primeiro, o aviso repetido do fornecedor encontra a compra paga mas sem
 * plan_applied_at, e acaba o trabalho (`resumed`).
 */
export async function confirmPlanPurchase(
  ref,
  { subscriptionId = null, now = new Date(), deps = {} } = {},
) {
  const d = { ...defaultDeps, ...deps };
  const purchase = await resolvePurchase(ref, d);
  if (!purchase) return { error: "PURCHASE_NOT_FOUND" };

  let settled = await d.settlePendingPurchase(purchase.id, {
    status: "paid",
    subscriptionId,
    now,
  });
  let resumed = false;
  if (!settled) {
    const current = await d.getPurchase(purchase.id);
    if (current?.status !== "paid") {
      return { error: "PURCHASE_NOT_PENDING", status: current?.status ?? null };
    }
    if (current.plan_applied_at) {
      return { ok: true, alreadySettled: true, purchase: current };
    }
    /*
     * Paga, mas o plano não chegou a mudar: uma chamada anterior falhou a
     * meio. Este aviso repetido acaba o trabalho, em vez de o dar por feito.
     */
    settled = current;
    resumed = true;
  }

  const previous = await d.getOrganizationPlan(settled.organization_id);
  const plan = await d.getPlanById(settled.plan_id);
  await d.setOrganizationPlan(settled.organization_id, settled.plan_id, { now });

  /* Só a partir daqui a compra conta como feita. */
  const applied = await d.markPurchasePlanApplied(settled.id, { subscriptionId, now });
  if (!applied) {
    /* Outro pedido acabou primeiro: o plano já mudou e já ficou no histórico. */
    return { ok: true, alreadySettled: true, purchase: await d.getPurchase(settled.id) };
  }
  settled = applied;

  await d.recordSystemAuditEvent(settled.organization_id, {
    action: AUDIT_ACTIONS.ORGANIZATION_PLAN_CHANGED,
    entityType: "organization",
    entityId: settled.organization_id,
    details: {
      from: previous?.plan?.name ?? null,
      to: plan?.name ?? null,
      via: "purchase",
      purchaseId: settled.id,
      provider: settled.provider,
    },
  });

  return resumed ? { ok: true, resumed: true, purchase: settled } : { ok: true, purchase: settled };
}

/** Pagamento falhado ou cancelado: a compra fica «failed»; o plano não muda. */
export async function failPlanPurchase(ref, { reason = null, now = new Date(), deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const purchase = await resolvePurchase(ref, d);
  if (!purchase) return { error: "PURCHASE_NOT_FOUND" };

  const settled = await d.settlePendingPurchase(purchase.id, {
    status: "failed",
    failureReason: reason,
    now,
  });
  if (!settled) {
    const current = await d.getPurchase(purchase.id);
    return current?.status === "failed"
      ? { ok: true, alreadySettled: true, purchase: current }
      : { error: "PURCHASE_NOT_PENDING", status: current?.status ?? null };
  }
  return { ok: true, purchase: settled };
}

/**
 * A subscrição acabou (cancelada, ou a renovação falhou de vez): a
 * organização volta à Demo já terminada — vê tudo, mas não cria nem envia,
 * como uma Demo no fim. Para o Diogo chamar no webhook do Stripe.
 */
export async function endPurchasedPlan(orgId, { reason = null, now = new Date(), deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const demoRef = await d.getPlanByName(DEMO_PLAN_NAME);
  const demo = demoRef ? await d.getPlanById(demoRef.id) : null;
  if (!demo?.duration_days) return { error: "DEMO_PLAN_NOT_FOUND" };

  const previous = await d.getOrganizationPlan(orgId);
  if (!previous) return { error: "ORG_NOT_FOUND" };

  await d.setOrganizationPlan(orgId, demo.id, { now });
  const ended = new Date(now.getTime() - demo.duration_days * 24 * 60 * 60 * 1000);
  await d.setOrganizationPlanStart(orgId, ended);

  await d.recordSystemAuditEvent(orgId, {
    action: AUDIT_ACTIONS.ORGANIZATION_PLAN_CHANGED,
    entityType: "organization",
    entityId: orgId,
    details: { from: previous.plan?.name ?? null, to: null, via: "subscription_ended", reason },
  });

  return { ok: true };
}

/*
 * Pagamento de teste (fornecedor «simulated»): faz de conta que o
 * fornecedor avisou a app. Só aceita compras desta organização feitas com o
 * fornecedor simulado. Devolve o mesmo que confirmPlanPurchase /
 * failPlanPurchase.
 */
export async function settleSimulatedPurchase({ orgId, purchaseId, outcome }) {
  const purchase = await getPurchase(purchaseId);

  if (
    !purchase ||
    Number(purchase.organization_id) !== Number(orgId) ||
    purchase.provider !== "simulated"
  ) {
    throwHttpError("Purchase not found", 404);
  }

  return outcome === "paid"
    ? confirmPlanPurchase({ purchaseId })
    : failPlanPurchase({ purchaseId }, { reason: "Pagamento de teste: falhado" });
}
