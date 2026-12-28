/*
 * Emails das propostas à medida (#333), com o aspeto dos emails do registo.
 *
 * - offerEmail: para os Administradores do cliente, na língua da organização.
 * - offerAcceptedNotice: para a DIGIK, em PT.
 */
import { netFromGross } from "@/lib/billing/vat";

import { button, escapeHtml, layout, plain } from "./signupEmails";

const TEXTS = {
  pt: {
    dateLocale: "pt-PT",
    subject: (company) => `A tua proposta do MyDigitalBot, ${company}`,
    hello: "Olá,",
    intro: (company) =>
      `Preparámos uma proposta à medida para a ${company}, com os valores que combinámos.`,
    offer: "Proposta",
    price: "Preço",
    priceValue: (gross, net) => `${gross}/mês com IVA (${net} sem IVA)`,
    unlimited: "Sem limite",
    until: (date) => `A proposta é válida até ${date}.`,
    cta: "Ver proposta",
    help: "Alguma dúvida, ou queres mudar alguma coisa? Responde a este email.",
    limits: {
      users: "Utilizadores",
      teamMembers: "Contas com login",
      assistants: "Assistentes",
      automations: "Automações",
      dailyMessagesPerChannel: "Envios por dia (cada canal)",
      collaboratorWeeklyMessages: "Mensagens por colaborador e por semana (cada canal)",
    },
  },
  en: {
    dateLocale: "en-GB",
    subject: (company) => `Your MyDigitalBot offer, ${company}`,
    hello: "Hi,",
    intro: (company) =>
      `We've prepared a custom offer for ${company}, with the terms we agreed.`,
    offer: "Offer",
    price: "Price",
    priceValue: (gross, net) => `${gross}/month incl. VAT (${net} excl. VAT)`,
    unlimited: "Unlimited",
    until: (date) => `The offer is valid until ${date}.`,
    cta: "View offer",
    help: "Any questions, or something to change? Just reply to this email.",
    limits: {
      users: "Users",
      teamMembers: "Accounts with login",
      assistants: "Assistants",
      automations: "Automations",
      dailyMessagesPerChannel: "Sends per day (each channel)",
      collaboratorWeeklyMessages: "Messages per collaborator per week (each channel)",
    },
  },
};

function money(cents, dateLocale) {
  return new Intl.NumberFormat(dateLocale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
    useGrouping: "always",
  }).format(cents / 100);
}

function table(rows) {
  return `  <table style="border-collapse: collapse; font-size: 14px;">
${rows
  .map(
    ([key, value]) =>
      `    <tr><td style="padding: 4px 16px 4px 0; color: #6b7280;">${escapeHtml(key)}</td><td style="padding: 4px 0;">${escapeHtml(value)}</td></tr>`,
  )
  .join("\n")}
  </table>`;
}

export function offerEmail({ locale, company, offer, appUrl }) {
  const lang = locale === "en" ? "en" : "pt";
  const t = TEXTS[lang];
  const companyText = plain(company);
  const url = `${appUrl}/${lang}/settings/plan`;
  const date = new Date(offer.expiresAt).toLocaleDateString(t.dateLocale, {
    timeZone: "Europe/Lisbon",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const price = t.priceValue(
    money(offer.amountCents, t.dateLocale),
    money(netFromGross(offer.amountCents), t.dateLocale),
  );
  const rows = [
    [t.offer, plain(offer.name, 80)],
    [t.price, price],
    ...Object.entries(t.limits).map(([key, label]) => [
      label,
      offer.limits[key] ?? t.unlimited,
    ]),
  ];

  const html = layout(`  <h2 style="color: #111827;">${escapeHtml(t.subject(companyText))}</h2>
  <p>${escapeHtml(t.hello)}</p>
  <p>${escapeHtml(t.intro(companyText))}</p>
${table(rows)}
  <p><strong>${escapeHtml(t.until(date))}</strong></p>
${button(url, t.cta)}
  <p style="font-size: 14px; color: #4b5563;">${escapeHtml(t.help)}</p>`);

  const text = [
    t.hello,
    "",
    t.intro(companyText),
    "",
    ...rows.map(([key, value]) => `${key}: ${value}`),
    "",
    t.until(date),
    "",
    `${t.cta}: ${url}`,
    "",
    t.help,
  ].join("\n");

  return { subject: t.subject(companyText), html, text };
}

export function offerAcceptedNotice({ organizationId, company, offer, acceptedBy, appUrl }) {
  const companyText = plain(company);
  const adminUrl = `${appUrl}/pt/platform-admin`;
  const rows = [
    ["Empresa", companyText],
    ["Organização", `#${organizationId}`],
    ["Proposta", plain(offer.name, 80)],
    ["Preço", `${money(offer.amountCents, "pt-PT")}/mês com IVA`],
    ["Aceite por", plain(acceptedBy, 254)],
  ];
  const next =
    "Combina o pagamento com o cliente. Depois de pago, muda o plano e os limites na Administração: aceitar não os altera.";

  const html = layout(`  <h2 style="color: #111827;">Proposta aceite</h2>
${table(rows)}
  <p>${escapeHtml(next)}</p>
${button(adminUrl, "Abrir a Administração")}`);
  const text = [
    "Proposta aceite.",
    "",
    ...rows.map(([key, value]) => `${key}: ${value}`),
    "",
    next,
    "",
    `Administração: ${adminUrl}`,
  ].join("\n");

  return { subject: `[MyDigitalBot] Proposta aceite: ${companyText}`, html, text };
}
