import { offerView } from "@/lib/plans/offers";
import { acceptSentOffer, latestOfferOfOrg } from "@/lib/repos/plans/organizationOffers.repo";

import { effectiveOfferLimits, notifyOfferAccepted } from "./offerNotices.service";

/* A proposta à medida vista pelo cliente (#333), em Plano e pagamento. */

const VISIBLE = ["sent", "accepted", "expired"];

/** A proposta do cliente, ou null. Um rascunho ou uma cancelada nunca saem daqui. */
export async function getCustomerOffer(orgId, { now = new Date() } = {}) {
  const offer = offerView(await latestOfferOfOrg(orgId), now);
  if (!offer || !VISIBLE.includes(offer.status)) return null;
  const { id, name, amountCents, status, expiresAt } = offer;
  return { id, name, amountCents, status, expiresAt, limits: await effectiveOfferLimits(offer) };
}

/**
 * O cliente aceita: fica registado e a DIGIK é avisada. Não muda o plano nem
 * os limites. Falha se a proposta expirou, foi cancelada ou já foi aceite.
 */
export async function acceptCustomerOffer({ orgId, offerId, user, now = new Date() }) {
  const row = await acceptSentOffer({ orgId, offerId, userId: user?.id, now });
  if (!row) return { error: "OFFER_NOT_AVAILABLE" };
  await notifyOfferAccepted(orgId, offerView(row, now), user?.email);
  return { ok: true };
}
