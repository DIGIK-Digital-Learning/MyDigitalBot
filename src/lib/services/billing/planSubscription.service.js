import {
  findPurchaseBySubscription,
  getPurchase,
  insertPlanPayment,
  listOpenPurchases,
  markPurchaseEnded,
} from "@/lib/repos/billing/billing.repo";
import { endPurchasedPlan } from "@/lib/services/billing/planPurchase.service";

/*
 * Loja online: a vida de uma subscrição depois da primeira compra.
 *
 *   - trocar de plano: a compra nova substitui a anterior, e a subscrição
 *     anterior tem de ser cancelada (endSupersededPurchases);
 *   - a subscrição acabou: a organização só perde o plano se essa
 *     subscrição for a da compra em vigor (endPlanForSubscription);
 *   - renovações: cada pagamento fica registado (recordPlanPayment).
 *
 * A compra em vigor de uma organização é a primeira de listOpenPurchases
 * (plan_applied_at mais recente, sem ended_at). Todas as funções podem ser
 * chamadas várias vezes para o mesmo aviso sem fazer nada a dobrar.
 */

const defaultDeps = {
  findPurchaseBySubscription,
  getPurchase,
  insertPlanPayment,
  listOpenPurchases,
  markPurchaseEnded,
  endPurchasedPlan,
};

/*
 * A compra de um aviso do fornecedor: pela subscrição e, se ainda não
 * estiver gravada (o aviso da fatura pode chegar antes do da sessão), pelo
 * id da compra que vai nos metadata.
 */
async function resolveSubscriptionPurchase({ provider, subscriptionId, purchaseId }, d) {
  if (provider && subscriptionId) {
    const bySubscription = await d.findPurchaseBySubscription(provider, subscriptionId);
    if (bySubscription) return bySubscription;
  }
  if (purchaseId != null) {
    const byId = await d.getPurchase(purchaseId);
    if (byId && byId.provider === provider) return byId;
  }
  return null;
}

/**
 * Termina as compras que foram substituídas por uma mais recente (troca de
 * plano). `cancelSubscription(purchase)` cancela a subscrição no fornecedor;
 * se lançar, a compra fica por terminar e o aviso repetido tenta outra vez.
 * Devolve { ok, ended: [ids] }.
 */
export async function endSupersededPurchases(
  orgId,
  { cancelSubscription = null, now = new Date(), deps = {} } = {},
) {
  const d = { ...defaultDeps, ...deps };
  const [, ...superseded] = await d.listOpenPurchases(orgId);

  const ended = [];
  for (const purchase of superseded) {
    if (cancelSubscription && purchase.provider_subscription_id) {
      await cancelSubscription(purchase);
    }
    await d.markPurchaseEnded(purchase.id, { now });
    ended.push(purchase.id);
  }
  return { ok: true, ended };
}

/**
 * A subscrição acabou no fornecedor (cancelada, ou a renovação falhou de
 * vez). Só tira o plano à organização se a subscrição for a da compra em
 * vigor: a de um plano antigo, cancelada numa troca, não desliga o novo.
 * `ref` = { provider, subscriptionId, purchaseId? }.
 * Devolve { ok, superseded? } ou { error }.
 */
export async function endPlanForSubscription(
  ref,
  { reason = null, now = new Date(), deps = {} } = {},
) {
  const d = { ...defaultDeps, ...deps };
  const purchase = await resolveSubscriptionPurchase(ref, d);
  if (!purchase) return { error: "PURCHASE_NOT_FOUND" };

  const [inForce] = await d.listOpenPurchases(purchase.organization_id);
  if (!inForce || Number(inForce.id) !== Number(purchase.id)) {
    if (!purchase.ended_at) await d.markPurchaseEnded(purchase.id, { now });
    return { ok: true, superseded: true };
  }

  const result = await d.endPurchasedPlan(purchase.organization_id, { reason, now });
  if (result?.error) return result;

  await d.markPurchaseEnded(purchase.id, { now });
  return { ok: true };
}

/**
 * Um pagamento da subscrição entrou (o primeiro ou uma renovação mensal).
 * Fica uma linha por fatura do fornecedor; é daqui que parte a fatura
 * fiscal. `payment` = { provider, subscriptionId, purchaseId?,
 * providerInvoiceId, billingReason, currency, amountCents, periodStart,
 * periodEnd, paidAt }.
 * Devolve { ok, alreadyRecorded?, payment } ou { error }.
 */
export async function recordPlanPayment(payment, { deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  if (!payment?.providerInvoiceId) return { error: "INVOICE_REF_MISSING" };

  const purchase = await resolveSubscriptionPurchase(payment, d);
  if (!purchase) return { error: "PURCHASE_NOT_FOUND" };

  /* Numa renovação cobra-se o preço da compra, não o preço em vigor. */
  if (
    purchase.amount_cents != null &&
    Number(purchase.amount_cents) !== Number(payment.amountCents)
  ) {
    console.warn("[Loja] pagamento com valor diferente do da compra", {
      purchaseId: purchase.id,
      expected: purchase.amount_cents,
      paid: payment.amountCents,
    });
  }

  const row = await d.insertPlanPayment({
    purchaseId: purchase.id,
    orgId: purchase.organization_id,
    provider: payment.provider,
    providerInvoiceId: payment.providerInvoiceId,
    billingReason: payment.billingReason ?? null,
    currency: String(payment.currency || purchase.currency || "EUR").toUpperCase(),
    amountCents: payment.amountCents,
    periodStart: payment.periodStart ?? null,
    periodEnd: payment.periodEnd ?? null,
    paidAt: payment.paidAt ?? new Date(),
  });

  return row
    ? { ok: true, payment: row, purchase }
    : { ok: true, alreadyRecorded: true, purchase };
}
