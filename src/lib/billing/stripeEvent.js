/*
 * Leitura dos avisos do Stripe (webhook). Código puro: diz o que um evento
 * significa para a loja, sem tocar na base de dados nem no Stripe.
 *
 * Devolve { kind, ... }:
 *   "paid"               a sessão foi paga → confirmar a compra
 *                        { providerRef, subscriptionId };
 *   "awaiting_payment"   a sessão terminou, mas o pagamento ainda não entrou
 *                        (métodos com confirmação posterior, como o débito
 *                        direto) → esperar pelo aviso seguinte;
 *   "failed"             a sessão expirou ou o pagamento falhou → falhar a
 *                        compra { providerRef, reason };
 *   "payment_recorded"   uma fatura da subscrição foi paga (a primeira ou
 *                        uma renovação) → registar o pagamento { payment };
 *   "payment_failed"     uma cobrança da subscrição falhou. O Stripe volta a
 *                        tentar; o plano não muda { subscriptionId };
 *   "subscription_ended" a subscrição acabou → terminar o plano, se for a
 *                        da compra em vigor { subscriptionId, purchaseId, reason };
 *   "ignored"            o evento não é da loja ou não interessa aqui.
 */

const PAID_STATUSES = new Set(["paid", "no_payment_required"]);

function idOf(value) {
  if (typeof value === "string") return value || null;
  return value?.id ?? null;
}

/* O id da compra que a loja pôs nos metadata (sessão e subscrição). */
function purchaseIdOf(metadata) {
  const id = Number(metadata?.purchase_id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function dateOf(seconds) {
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : null;
}

/* Só interessam as sessões abertas pela loja (levam o id da compra). */
function isStoreSession(session) {
  return Boolean(session?.id && purchaseIdOf(session?.metadata));
}

function readSession(type, session) {
  if (!isStoreSession(session)) return { kind: "ignored" };
  const subscriptionId = idOf(session.subscription);

  switch (type) {
    case "checkout.session.completed":
      /* «completed» não quer dizer «pago»: ver payment_status. */
      return PAID_STATUSES.has(session.payment_status)
        ? { kind: "paid", providerRef: session.id, subscriptionId }
        : { kind: "awaiting_payment", providerRef: session.id };
    case "checkout.session.async_payment_succeeded":
      return { kind: "paid", providerRef: session.id, subscriptionId };
    case "checkout.session.async_payment_failed":
      return { kind: "failed", providerRef: session.id, reason: "Stripe: pagamento falhado" };
    default:
      return { kind: "failed", providerRef: session.id, reason: "Stripe: sessão expirada" };
  }
}

/*
 * A subscrição de uma fatura. Nas versões recentes da API do Stripe vem em
 * parent.subscription_details; nas antigas, em invoice.subscription.
 */
function invoiceSubscription(invoice) {
  const details = invoice?.parent?.subscription_details ?? invoice?.subscription_details ?? null;
  return {
    subscriptionId: idOf(details?.subscription) ?? idOf(invoice?.subscription),
    purchaseId: purchaseIdOf(details?.metadata),
  };
}

function readInvoice(type, invoice, event) {
  const { subscriptionId, purchaseId } = invoiceSubscription(invoice);
  if (!invoice?.id || !subscriptionId) return { kind: "ignored" };

  if (type === "invoice.payment_failed") {
    return { kind: "payment_failed", subscriptionId, purchaseId };
  }

  const period = invoice.lines?.data?.[0]?.period ?? null;
  return {
    kind: "payment_recorded",
    payment: {
      provider: "stripe",
      subscriptionId,
      purchaseId,
      providerInvoiceId: invoice.id,
      billingReason: invoice.billing_reason ?? null,
      currency: String(invoice.currency || "eur").toUpperCase(),
      amountCents: Number(invoice.amount_paid ?? 0),
      periodStart: dateOf(period?.start ?? invoice.period_start),
      periodEnd: dateOf(period?.end ?? invoice.period_end),
      paidAt: dateOf(invoice.status_transitions?.paid_at) ?? dateOf(event?.created) ?? new Date(),
    },
  };
}

export function readStripeEvent(event) {
  const object = event?.data?.object;

  switch (event?.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      return readSession(event.type, object);

    case "invoice.paid":
    case "invoice.payment_failed":
      return readInvoice(event.type, object, event);

    case "customer.subscription.deleted": {
      const purchaseId = purchaseIdOf(object?.metadata);
      if (!object?.id || !purchaseId) return { kind: "ignored" };
      return {
        kind: "subscription_ended",
        subscriptionId: object.id,
        purchaseId,
        reason: `Stripe: ${object.cancellation_details?.reason || "subscrição terminada"}`,
      };
    }

    default:
      return { kind: "ignored" };
  }
}
