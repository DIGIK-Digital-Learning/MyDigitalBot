import { parseAmountToCents } from "@/lib/billing/amount";
import { offerExpiry, offerHistoryView, offerView } from "@/lib/plans/offers";
import {
  insertOffer,
  listOffersOfOrg,
  updateOfferIn,
} from "@/lib/repos/plans/organizationOffers.repo";
import { getPlanById, listOrganizationsWithPlan } from "@/lib/repos/plans/plans.repo";

import { emailOfferToCustomer } from "./offerNotices.service";
import { INTERNAL_PLAN_NAME, ownLimitsPatch } from "./platformAdmin.service";
import { LIMIT_OVERRIDE_COLUMNS } from "./planLimits";

/*
 * Propostas de planos à medida (#332), só para a equipa DIGIK. Nenhuma destas
 * ações muda o plano nem os limites do cliente: isso é ao pagar (#333).
 */

const MAX_NAME = 80;
/* 100 000 €/mês, como nos preços dos planos: evita um zero a mais. */
const MAX_AMOUNT_CENTS = 10_000_000;

/* Valida os campos da proposta. Devolve `{ fields }` ou `{ error }`. */
async function offerFields({ name, planId, limits, amount }) {
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > MAX_NAME) return { error: "INVALID_NAME" };

  const amountCents = parseAmountToCents(amount);
  if (!amountCents || amountCents > MAX_AMOUNT_CENTS) return { error: "INVALID_AMOUNT" };

  if (ownLimitsPatch(limits).error) return { error: "INVALID_LIMITS" };

  /* A Demo tem prazo e o Interno é da DIGIK: não servem de ponto de partida. */
  const plan = Number.isInteger(planId) ? await getPlanById(planId) : null;
  if (!plan || plan.duration_days || plan.name === INTERNAL_PLAN_NAME) {
    return { error: "INVALID_PLAN" };
  }

  return {
    fields: {
      name: cleanName,
      plan_id: plan.id,
      amount_cents: amountCents,
      limits: Object.fromEntries(
        Object.keys(LIMIT_OVERRIDE_COLUMNS).map((key) => [key, limits[key] ?? null]),
      ),
    },
  };
}

/** O histórico de propostas de uma organização (#358), só para consulta. */
export async function listOfferHistory(orgId, { now = new Date() } = {}) {
  return (await listOffersOfOrg(orgId)).map((row) => offerHistoryView(row, now));
}

/** Cria uma proposta em rascunho. Só uma em aberto por organização. */
export async function createOffer({ orgId, input, userId, now = new Date() }) {
  const { fields, error } = await offerFields(input);
  if (error) return { error };

  const org = (await listOrganizationsWithPlan()).find((row) => Number(row.id) === Number(orgId));
  if (!org) return { error: "ORG_NOT_FOUND" };

  try {
    return { offer: offerView(await insertOffer(org.id, fields, { createdBy: userId }), now) };
  } catch (err) {
    if (err?.code === "OFFER_OPEN") return { error: "OFFER_OPEN" };
    throw err;
  }
}

/** Edita um rascunho. Depois de enviada, a proposta já não muda. */
export async function editOffer({ offerId, input, now = new Date() }) {
  const { fields, error } = await offerFields(input);
  if (error) return { error };
  return changed(await updateOfferIn(offerId, ["draft"], fields, { now }), now);
}

function changed(row, now) {
  return row ? { offer: offerView(row, now) } : { error: "OFFER_CHANGED" };
}

/* Grava e manda (ou volta a mandar) a proposta por email ao cliente (#333). */
async function changedAndEmailed(row, now) {
  const result = changed(row, now);
  if (result.error) return result;
  return { ...result, email: await emailOfferToCustomer(row.organization_id, result.offer) };
}

/** Envia o rascunho: começam a contar os 30 dias. */
export async function sendOffer({ offerId, now = new Date() }) {
  const patch = {
    status: "sent",
    sent_at: now.toISOString(),
    expires_at: offerExpiry(now).toISOString(),
  };
  return changedAndEmailed(await updateOfferIn(offerId, ["draft"], patch, { now }), now);
}

/** Mais 30 dias a partir de hoje, quer já tenha expirado quer não. */
export async function renewOffer({ offerId, now = new Date() }) {
  const patch = { expires_at: offerExpiry(now).toISOString() };
  return changedAndEmailed(await updateOfferIn(offerId, ["sent"], patch, { now }), now);
}

/** Cancela um rascunho ou uma enviada. Uma paga não se cancela aqui. */
export async function cancelOffer({ offerId, now = new Date() }) {
  return changed(
    await updateOfferIn(offerId, ["draft", "sent"], { status: "canceled" }, { now }),
    now,
  );
}
