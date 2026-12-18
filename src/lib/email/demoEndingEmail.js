/*
 * #248 parte 2: aviso ao dono de que a Demo está a acabar, na língua da
 * organização (PT ou EN). Mesmo aspeto dos emails do registo.
 */
import { button, escapeHtml, layout, plain } from "./signupEmails";

const TEXTS = {
  pt: {
    subject: (date) => `A tua Demo do MyDigitalBot acaba a ${date}`,
    hello: (n) => `Olá ${n},`,
    intro: (c, date) =>
      `A Demo da <strong>${c}</strong> acaba a <strong>${date}</strong>.`,
    after:
      "Depois disso continuas a ver tudo o que criaste, mas deixa de ser possível criar e enviar mensagens até ativares um plano.",
    keep: "Para continuar, responde a este email e a equipa do MyDigitalBot ajuda-te a escolher o plano certo.",
    cta: "Abrir o MyDigitalBot",
    help: "Alguma dúvida? Responde a este email ou escreve para support@mydigitalbot.com.",
    dateLocale: "pt-PT",
  },
  en: {
    subject: (date) => `Your MyDigitalBot Demo ends on ${date}`,
    hello: (n) => `Hi ${n},`,
    intro: (c, date) =>
      `The <strong>${c}</strong> Demo ends on <strong>${date}</strong>.`,
    after:
      "After that you can still see everything you created, but you won't be able to create or send messages until you activate a plan.",
    keep: "To keep going, reply to this email and the MyDigitalBot team will help you pick the right plan.",
    cta: "Open MyDigitalBot",
    help: "Any questions? Reply to this email or write to support@mydigitalbot.com.",
    dateLocale: "en-GB",
  },
};

export function formatDemoEnd(endsAt, locale) {
  const t = TEXTS[locale === "en" ? "en" : "pt"];
  return new Date(endsAt).toLocaleString(t.dateLocale, {
    timeZone: "Europe/Lisbon",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function demoEndingEmail({ locale, name, company, endsAt, appUrl }) {
  const lang = locale === "en" ? "en" : "pt";
  const t = TEXTS[lang];
  const firstName = plain(name, 80).split(" ")[0] || plain(name, 80);
  const companyText = plain(company);
  const date = formatDemoEnd(endsAt, lang);
  const dashboardUrl = `${String(appUrl).replace(/\/$/, "")}/${lang}/dashboard`;

  const html = layout(`  <h2 style="color: #111827;">${escapeHtml(t.subject(date))}</h2>
  <p>${escapeHtml(t.hello(firstName))}</p>
  <p>${t.intro(escapeHtml(companyText), escapeHtml(date))}</p>
  <p>${escapeHtml(t.after)}</p>
  <p>${escapeHtml(t.keep)}</p>
${button(dashboardUrl, t.cta)}
  <p style="font-size: 14px; color: #4b5563;">${escapeHtml(t.help)}</p>`);

  const text = [
    t.hello(firstName),
    "",
    t.intro(companyText, date).replace(/<\/?strong>/g, ""),
    "",
    t.after,
    "",
    t.keep,
    "",
    `${t.cta}: ${dashboardUrl}`,
    "",
    t.help,
  ].join("\n");

  return { subject: t.subject(date), html, text };
}
