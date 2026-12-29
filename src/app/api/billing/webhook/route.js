export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getStripeClient, getStripeWebhookSecret } from "@/lib/billing/stripeClient";
import { handleStripeEvent } from "@/lib/services/billing/stripeWebhook.service";

/*
 * Webhook do Stripe (sem sessão: quem chama é o Stripe). A route confirma a
 * assinatura com o corpo EM BRUTO e entrega o evento ao service.
 *   400: assinatura em falta ou inválida (o Stripe não repete);
 *   200: evento tratado ou sem interesse para a loja;
 *   500: erro nosso (o Stripe repete o aviso mais tarde);
 *   503: Stripe por configurar neste ambiente.
 */
export async function POST(request) {
  const stripe = getStripeClient();
  const secret = getStripeWebhookSecret();
  if (!stripe || !secret) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event;
  try {
    const rawBody = await request.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    const outcome = await handleStripeEvent(event);
    return NextResponse.json({ received: true, handled: outcome.handled });
  } catch (error) {
    console.error("[Stripe webhook] erro", {
      type: event?.type,
      eventId: event?.id,
      error: error?.message,
    });
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
