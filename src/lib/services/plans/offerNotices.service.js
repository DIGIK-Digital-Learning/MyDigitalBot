import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import { DEFAULT_REPLY_TO, sendEmail } from "@/lib/email/mailjet";
import { offerAcceptedNotice, offerEmail } from "@/lib/email/offerEmails";
import { getAuthUsersInfo, listMembers } from "@/lib/repos/organizations/organizationMembers.repo";
import { getOfferOrganization } from "@/lib/repos/plans/organizationOffers.repo";
import { getPlanById } from "@/lib/repos/plans/plans.repo";

import { LIMIT_COLUMNS, LIMIT_OVERRIDE_COLUMNS } from "./planLimits";

/* Emails das propostas à medida (#333). Um email que falha não desfaz nada. */

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://mydigitalbot.com").replace(/\/+$/, "");

/*
 * Só se escreve ao cliente quando ele consegue abrir a proposta: com a loja
 * ligada e nunca nas pré-visualizações da Vercel (staging e branches), que
 * usam a base de dados da produção e cujo link os clientes não abrem.
 */
export function offerEmailsEnabled(env = process.env) {
  return isStoreEnabled() && env.VERCEL_ENV !== "preview";
}

/* Os limites com que o cliente fica: os da proposta e, vazios, os do plano. */
export async function effectiveOfferLimits(offer) {
  const plan = await getPlanById(offer.planId);
  return Object.fromEntries(
    Object.keys(LIMIT_OVERRIDE_COLUMNS).map((key) => [
      key,
      offer.limits[key] ?? plan?.[LIMIT_COLUMNS[key]] ?? null,
    ]),
  );
}

function logFailure(kind, orgId, error) {
  console.error("[Offer] email failed", {
    kind,
    organizationId: orgId,
    message: error?.message || String(error),
  });
}

/*
 * Manda a proposta ao dono e aos Administradores do cliente. Devolve
 * "sent", "failed" ou "off" (emails desligados), para o ecrã o dizer.
 */
export async function emailOfferToCustomer(orgId, offer) {
  if (!offerEmailsEnabled()) return "off";
  try {
    const org = await getOfferOrganization(orgId);
    const admins = (await listMembers(orgId)).filter((member) => member.typeKey === "admin");
    const ids = new Set([org.owner_user_id, ...admins.map((m) => m.authUserId)].filter(Boolean));
    const contacts = Object.values(await getAuthUsersInfo([...ids]));
    const to = contacts.filter((contact) => contact?.email).map(({ email }) => ({ email }));

    const result = await sendEmail({
      to,
      customId: `offer-${offer.id}`,
      ...offerEmail({
        locale: org.locale,
        company: org.name,
        offer: { ...offer, limits: await effectiveOfferLimits(offer) },
        appUrl: SITE_URL,
      }),
    });
    return result.sent ? "sent" : "failed";
  } catch (error) {
    logFailure("customer", orgId, error);
    return "failed";
  }
}

/* Avisa a DIGIK de que o cliente aceitou; também aparece na Administração. */
export async function notifyOfferAccepted(orgId, offer, acceptedBy) {
  try {
    const org = await getOfferOrganization(orgId);
    await sendEmail({
      to: { email: process.env.SIGNUP_NOTIFY_EMAIL || DEFAULT_REPLY_TO },
      replyTo: acceptedBy,
      customId: `offer-accepted-${offer.id}`,
      ...offerAcceptedNotice({
        organizationId: orgId,
        company: org.name,
        offer,
        acceptedBy,
        appUrl: SITE_URL,
      }),
    });
  } catch (error) {
    logFailure("accepted", orgId, error);
  }
}
