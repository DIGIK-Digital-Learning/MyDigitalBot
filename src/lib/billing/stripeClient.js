import "server-only";

import Stripe from "stripe";

/*
 * O cliente do Stripe, criado só quando é preciso: importar este ficheiro
 * sem STRIPE_SECRET_KEY não dá erro (o simulado continua a funcionar).
 * As chaves vivem no .env.local e na Vercel, nunca no código.
 */
let cached = null;
let cachedKey = null;

export function getStripeClient(env = process.env) {
  const key = (env.STRIPE_SECRET_KEY || "").trim();
  if (!key) return null;
  if (!cached || cachedKey !== key) {
    cached = new Stripe(key);
    cachedKey = key;
  }
  return cached;
}

export function getStripeWebhookSecret(env = process.env) {
  return (env.STRIPE_WEBHOOK_SECRET || "").trim() || null;
}
