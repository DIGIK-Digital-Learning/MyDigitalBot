import crypto from "node:crypto";

import { gestixBuyerView } from "@/lib/billing/gestixBuyer";
import {
  findLatestPaidPurchaseByEmail,
  getBillingProfile,
} from "@/lib/repos/billing/billing.repo";

/*
 * Dados de faturação para a Gestix (fatura de cada pagamento do Stripe).
 * A Gestix pergunta pelo email do pagamento; a loja encontra a compra paga
 * mais recente desse email e devolve a faturação da organização.
 *
 * Usa-se a faturação atual da organização (organization_billing), não a
 * cópia da compra: numa renovação, a fatura sai com os dados de agora. Se a
 * organização já não tiver faturação, vale a cópia da compra.
 */

const defaultDeps = { findLatestPaidPurchaseByEmail, getBillingProfile };

export async function getGestixBuyer(email, { deps = {} } = {}) {
  const d = { ...defaultDeps, ...deps };
  const purchase = await d.findLatestPaidPurchaseByEmail(email);
  if (!purchase) return { encontrado: false };

  const current = await d.getBillingProfile(purchase.organization_id);
  const billing = current ?? purchase.billing ?? null;
  return gestixBuyerView(billing, purchase.tax_treatment);
}

/*
 * Confere o token da Gestix. Na Vercel fica só o HASH (sha256, em hex) em
 * GESTIX_TOKEN_HASH; o token vai para as Preferences da Gestix e nunca por
 * email nem chat (como na Academy). Sem hash configurado, recusa tudo.
 */
export function isGestixTokenValid(authorization, env = process.env) {
  const expected = String(env.GESTIX_TOKEN_HASH || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(expected)) return false;

  const match = /^Bearer\s+(\S+)$/i.exec(String(authorization || "").trim());
  if (!match) return false;

  const received = crypto.createHash("sha256").update(match[1]).digest();
  return crypto.timingSafeEqual(received, Buffer.from(expected, "hex"));
}
