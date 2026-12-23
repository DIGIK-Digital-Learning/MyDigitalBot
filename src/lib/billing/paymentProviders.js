/*
 * Fornecedores de pagamento da loja. É AQUI que o Stripe entra (Diogo):
 * ver docs/PAGAMENTOS-stripe.md.
 *
 * Um fornecedor é um objeto com:
 *   name: o nome gravado em plan_purchase.provider ("simulated", "stripe"…)
 *   createCheckout({ purchase, plan, billing, customerEmail, successUrl, cancelUrl })
 *     → { redirectUrl, providerRef }
 *       redirectUrl: para onde o browser do cliente vai pagar;
 *       providerRef: o id do pagamento no fornecedor (ex.: id da sessão do
 *       Stripe Checkout), guardado na compra para a encontrar no webhook.
 *
 * Quando o pagamento é confirmado ou falha, o fornecedor (no webhook dele)
 * chama confirmPlanPurchase / failPlanPurchase de
 * src/lib/services/billing/planPurchase.service.js.
 */

import { stripeProvider } from "@/lib/billing/stripeProvider";

/*
 * Pagamento a fingir: leva a uma página «Pagamento de teste» com «Pagar» e
 * «Falhar». Nunca funciona na produção da Vercel (VERCEL_ENV=production),
 * para ninguém ativar um plano sem pagar.
 */
export const simulatedProvider = Object.freeze({
  name: "simulated",
  async createCheckout({ purchase, locale = "pt" }) {
    const prefix = locale === "en" ? "/en" : "";
    return {
      providerRef: `sim_${purchase.id}`,
      redirectUrl: `${prefix}/settings/plan/test-payment?purchase=${purchase.id}`,
    };
  },
});

export function isSimulatedPaymentAllowed(env = process.env) {
  return env.VERCEL_ENV !== "production";
}

const PROVIDERS = {
  simulated: simulatedProvider,
  stripe: stripeProvider,
};

/*
 * O fornecedor em uso: PAYMENT_PROVIDER na Vercel ("stripe" quando estiver
 * pronto). Sem a variável, é o simulado — que na produção é recusado.
 */
export function getPaymentProvider(env = process.env) {
  const name = (env.PAYMENT_PROVIDER || "simulated").trim();
  const provider = PROVIDERS[name];
  if (!provider) return { error: "PAYMENT_PROVIDER_UNKNOWN" };
  if (provider === simulatedProvider && !isSimulatedPaymentAllowed(env)) {
    return { error: "PAYMENT_PROVIDER_NOT_CONFIGURED" };
  }
  /* Stripe escolhido mas sem chave: recusar antes de gravar a compra. */
  if (provider === stripeProvider && !(env.STRIPE_SECRET_KEY || "").trim()) {
    return { error: "PAYMENT_PROVIDER_NOT_CONFIGURED" };
  }
  return { provider };
}
