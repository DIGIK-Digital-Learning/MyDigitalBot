import { getStripeClient } from "@/lib/billing/stripeClient";

/*
 * Fornecedor de pagamento «stripe»: abre uma sessão do Stripe Checkout para
 * uma subscrição mensal. Ver docs/PAGAMENTOS-stripe.md.
 *
 * - Cobra sempre o `amountCents` que a loja calculou (já com o IVA, se
 *   houver), com price_data: não há Prices criados no Stripe nem lista de
 *   planos aqui. O IVA não se recalcula.
 * - O NIF e a morada não se pedem outra vez: já estão em `billing`.
 * - O id da compra e o da organização vão nos metadata da sessão e da
 *   subscrição, para o webhook saber de quem é cada aviso.
 */

export function purchaseMetadata(purchase) {
  return {
    purchase_id: String(purchase.id),
    organization_id: String(purchase.organization_id),
    plan_id: String(purchase.plan_id),
  };
}

export function createStripeProvider({ getClient = getStripeClient } = {}) {
  return Object.freeze({
    name: "stripe",
    async createCheckout({
      purchase,
      plan,
      currency,
      amountCents,
      customerEmail,
      locale = "pt",
      successUrl,
      cancelUrl,
    }) {
      const stripe = getClient();
      if (!stripe) throw new Error("STRIPE_SECRET_KEY em falta");
      if (!Number.isInteger(amountCents) || amountCents <= 0) {
        throw new Error("Valor a cobrar inválido");
      }

      const metadata = purchaseMetadata(purchase);
      const session = await stripe.checkout.sessions.create(
        {
          mode: "subscription",
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: String(currency || "EUR").toLowerCase(),
                unit_amount: amountCents,
                recurring: { interval: "month" },
                product_data: { name: `MyDigitalBot ${plan.name}` },
              },
            },
          ],
          client_reference_id: metadata.purchase_id,
          metadata,
          subscription_data: { metadata },
          ...(customerEmail ? { customer_email: customerEmail } : {}),
          locale: locale === "en" ? "en" : "pt",
          success_url: successUrl,
          cancel_url: cancelUrl,
        },
        /* Um pedido repetido para a mesma compra não abre duas sessões. */
        { idempotencyKey: `plan_purchase_${metadata.purchase_id}` },
      );

      return { providerRef: session.id, redirectUrl: session.url };
    },
  });
}

export const stripeProvider = createStripeProvider();
