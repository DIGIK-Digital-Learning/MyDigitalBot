import { getStripeClient } from "@/lib/billing/stripeClient";
import { readStripeEvent } from "@/lib/billing/stripeEvent";
import {
  confirmPlanPurchase,
  failPlanPurchase,
} from "@/lib/services/billing/planPurchase.service";
import {
  endPlanForSubscription,
  endSupersededPurchases,
  recordPlanPayment,
} from "@/lib/services/billing/planSubscription.service";

/*
 * O que a loja faz com cada aviso do Stripe. A route já confirmou a
 * assinatura; aqui decide-se o passo.
 *
 * Devolve { handled, kind, result? }. Uma recusa conhecida (compra que não
 * existe, compra que já não está pendente) NÃO é erro: responde-se 200, para
 * o Stripe não repetir um aviso que nunca vai passar. Um erro inesperado
 * (base de dados em baixo, Stripe em baixo) é lançado: a route responde 500
 * e o Stripe repete o aviso mais tarde.
 */

const PROVIDER = "stripe";

/*
 * Cancela no Stripe a subscrição de uma compra substituída (troca de
 * plano), sem acerto do mês já pago. Uma subscrição que já não existe ou já
 * está cancelada conta como feita.
 */
export async function cancelStripeSubscription(purchase, { getClient = getStripeClient } = {}) {
  if (purchase?.provider !== PROVIDER || !purchase.provider_subscription_id) return;
  const stripe = getClient();
  if (!stripe) throw new Error("STRIPE_SECRET_KEY em falta");

  let subscription;
  try {
    subscription = await stripe.subscriptions.retrieve(purchase.provider_subscription_id);
  } catch (error) {
    if (error?.code === "resource_missing") return;
    throw error;
  }
  if (subscription?.status === "canceled") return;
  await stripe.subscriptions.cancel(purchase.provider_subscription_id);
}

const defaultDeps = {
  confirmPlanPurchase,
  failPlanPurchase,
  endPlanForSubscription,
  endSupersededPurchases,
  recordPlanPayment,
  cancelSubscription: cancelStripeSubscription,
};

async function handlePaid(read, d) {
  const ref = { provider: PROVIDER, providerRef: read.providerRef };
  const result = await d.confirmPlanPurchase(ref, { subscriptionId: read.subscriptionId });
  if (result?.error) return result;

  /*
   * Troca de plano: cancelar a subscrição anterior, senão o cliente paga as
   * duas. Corre também num aviso repetido (alreadySettled), para acabar um
   * cancelamento que tenha falhado da primeira vez.
   */
  const orgId = result.purchase?.organization_id;
  if (orgId != null) {
    await d.endSupersededPurchases(orgId, { cancelSubscription: d.cancelSubscription });
  }
  return result;
}

export async function handleStripeEvent(event, { deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const read = readStripeEvent(event);

  let result;
  switch (read.kind) {
    case "paid":
      result = await handlePaid(read, d);
      break;
    case "failed":
      result = await d.failPlanPurchase(
        { provider: PROVIDER, providerRef: read.providerRef },
        { reason: read.reason },
      );
      break;
    case "payment_recorded":
      result = await d.recordPlanPayment(read.payment);
      break;
    case "subscription_ended":
      result = await d.endPlanForSubscription(
        { provider: PROVIDER, subscriptionId: read.subscriptionId, purchaseId: read.purchaseId },
        { reason: read.reason },
      );
      break;
    case "payment_failed":
      /* O Stripe volta a tentar; se desistir, chega «subscription_ended». */
      console.warn("[Stripe webhook] cobrança falhada", {
        eventId: event?.id,
        subscriptionId: read.subscriptionId,
        purchaseId: read.purchaseId,
      });
      return { handled: false, kind: read.kind };
    default:
      return { handled: false, kind: read.kind };
  }

  if (result?.error) {
    console.warn("[Stripe webhook] aviso sem efeito", {
      type: event?.type,
      eventId: event?.id,
      error: result.error,
      status: result.status ?? null,
    });
  }

  return { handled: !result?.error, kind: read.kind, result };
}
