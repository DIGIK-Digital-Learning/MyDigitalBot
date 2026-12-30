/* Propostas de planos à medida (#332): regras puras, sem base de dados. */

/* Quanto tempo o cliente tem para pagar, a contar do envio ou da renovação. */
export const OFFER_VALID_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function offerExpiry(now) {
  return new Date(now.getTime() + OFFER_VALID_DAYS * DAY_MS);
}

/* O estado que se mostra: aceite pelo cliente (#333), ou expirada se passou o prazo. */
export function offerStatus(row, now = new Date()) {
  if (row.status !== "sent") return row.status;
  if (row.accepted_at) return "accepted";
  return new Date(row.expires_at) <= now ? "expired" : "sent";
}

/* Em aberto: ainda se pode editar, enviar, renovar ou cancelar. */
export function isOpenOffer(offer) {
  return ["draft", "sent", "accepted", "expired"].includes(offer?.status);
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
    acceptedAt: row.accepted_at ?? null,
  };
}

/*
 * Uma linha do histórico (#358). Depois de cancelada, a proposta já não muda:
 * a data da última alteração é a do cancelamento.
 */
export function offerHistoryView(row, now = new Date()) {
  return {
    ...offerView(row, now),
    createdAt: row.created_at,
    paidAt: row.paid_at ?? null,
    canceledAt: row.status === "canceled" ? row.updated_at : null,
  };
}
