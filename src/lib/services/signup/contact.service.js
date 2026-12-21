/**
 * Formulário de contacto do site (pedido de demonstração).
 *
 * O pedido é gravado na base de dados do bot e enviado para o HubSpot da
 * DIGIK. Basta um dos dois correr bem para o pedido não se perder.
 */
import { sendDemoRequestToHubspot } from "@/lib/hubspot";
import { createContact, hasRecentContactFromEmail } from "@/lib/repos/signup/contact.repo";

/* Um pedido por email a cada 10 minutos. */
const CONTACT_COOLDOWN_MS = 10 * 60 * 1000;

export async function isContactTooSoon(email, { now = Date.now() } = {}) {
  const sinceIso = new Date(now - CONTACT_COOLDOWN_MS).toISOString();
  return hasRecentContactFromEmail(email, sinceIso);
}

/**
 * Grava e envia o pedido. Devolve o id do contacto gravado (ou null se só o
 * HubSpot o recebeu). Lança quando nenhum dos dois correu bem.
 */
export async function submitContactRequest({
  name,
  email,
  company,
  message,
  plan,
  origem,
  pageUri,
  pageName,
}) {
  const [saved, hubspot] = await Promise.allSettled([
    createContact({
      name,
      email,
      company: company || null,
      message,
      source: "landing_page",
      status: "new",
    }),
    sendDemoRequestToHubspot({
      name,
      email,
      company,
      message,
      plan,
      origem,
      pageUri,
      pageName,
    }),
  ]);

  const hubspotOk = hubspot.status === "fulfilled" && hubspot.value?.status === "ok";

  if (saved.status === "rejected") {
    console.error("[contact-form] erro na BD:", saved.reason);
    if (!hubspotOk) throw saved.reason;
  }

  return saved.status === "fulfilled" ? saved.value.id : null;
}
