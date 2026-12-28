/* Propostas de planos à medida (#332): regras puras, sem base de dados. */

/* Quanto tempo o cliente tem para pagar, a contar do envio ou da renovação. */
export const OFFER_VALID_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function offerExpiry(now) {
  return new Date(now.getTime() + OFFER_VALID_DAYS * DAY_MS);
}

/* O estado que se mostra: uma enviada fora do prazo está «expirada». */
export function offerStatus(row, now = new Date()) {
  return row.status === "sent" && new Date(row.expires_at) <= now ? "expired" : row.status;
}

/* Em aberto: ainda se pode editar, enviar, renovar ou cancelar. */
export function isOpenOffer(offer) {
  return ["draft", "sent", "expired"].includes(offer?.status);
}

export function offerView(row, now = new Date()) {
  if (!row) return null;
  return {
    id: row.id,
    planId: row.plan_id,
    name: row.name,
    limits: row.limits ?? {},
    amountCents: row.amount_cents,
    status: offerStatus(row, now),
    sentAt: row.sent_at ?? null,
    expiresAt: row.expires_at ?? null,
  };
}
