/*
 * Emails do registo (#246, #248 parte 2), com o mesmo aspeto dos templates
 * do Supabase (EMAILS-supabase-PT.md).
 *
 * - welcomeEmail: para quem se registou, na língua escolhida (PT ou EN).
 * - newOrganizationNotice: para a DIGIK (SIGNUP_NOTIFY_EMAIL), em PT.
 */

const COUNTRY_NAMES = {
  PT: "Portugal", ES: "Espanha", FR: "França", GB: "Reino Unido",
  IE: "Irlanda", DE: "Alemanha", IT: "Itália", NL: "Países Baixos",
  BE: "Bélgica", CH: "Suíça", LU: "Luxemburgo", BR: "Brasil",
  AO: "Angola", MZ: "Moçambique", CV: "Cabo Verde", US: "Estados Unidos",
  OTHER: "Outro país",
};

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* Nos assuntos e no texto simples: sem quebras de linha nem excesso. */
export function plain(value, max = 120) {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
}

export function layout(inner) {
  return `<div style="font-family: Arial, Helvetica, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937; line-height: 1.5;">
${inner}
  <p style="font-size: 12px; color: #9ca3af;">MyDigitalBot · support@mydigitalbot.com</p>
</div>`;
}

/*
 * Botão que fica arredondado também no Outlook do computador: o Outlook
 * ignora border-radius e padding num link, por isso recebe um botão VML
 * (v:roundrect) só para ele; os outros programas veem a tabela normal.
 */
export function button(href, label) {
  const url = escapeHtml(href);
  const text = escapeHtml(label);
  const width = Math.max(180, Math.round(String(label).length * 9 + 48));
  return `<div style="margin: 28px 0;">
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:44px;v-text-anchor:middle;width:${width}px;" arcsize="14%" stroke="f" fillcolor="#2563eb">
<w:anchorlock/>
<center style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;">${text}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-->
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td style="border-radius: 6px; background: #2563eb;">
<a href="${url}" style="display: inline-block; padding: 12px 22px; border-radius: 6px; background: #2563eb; color: #ffffff; font-family: Arial, Helvetica, sans-serif; font-size: 15px; font-weight: bold; text-decoration: none;">${text}</a>
</td></tr></table>
<!--<![endif]-->
</div>`;
}

const WELCOME = {
  pt: {
    subject: (c) => `Boas-vindas ao MyDigitalBot, ${c}`,
    hello: (n) => `Olá ${n},`,
    intro: (c) =>
      `A conta da <strong>${c}</strong> está criada. Tens <strong>7 dias</strong> para experimentar o MyDigitalBot.`,
    channels:
      "A equipa do MyDigitalBot vai ligar o WhatsApp e o Teams da tua empresa e avisa-te quando estiverem prontos. Até lá podes preparar tudo: criar assistentes, grupos e mensagens, e convidar colegas para a Equipa.",
    cta: "Abrir o MyDigitalBot",
    help: "Alguma dúvida? Responde a este email ou escreve para support@mydigitalbot.com.",
  },
  en: {
    subject: (c) => `Welcome to MyDigitalBot, ${c}`,
    hello: (n) => `Hi ${n},`,
    intro: (c) =>
      `The <strong>${c}</strong> account is ready. You have <strong>7 days</strong> to try MyDigitalBot.`,
    channels:
      "The MyDigitalBot team will connect your company's WhatsApp and Teams and let you know when they're ready. Meanwhile you can set everything up: create assistants, groups and messages, and invite colleagues to your Team.",
    cta: "Open MyDigitalBot",
    help: "Any questions? Reply to this email or write to support@mydigitalbot.com.",
  },
};

export function welcomeEmail({ locale, name, company, appUrl }) {
  const t = WELCOME[locale === "en" ? "en" : "pt"];
  const lang = locale === "en" ? "en" : "pt";
  const firstName = plain(name, 80).split(" ")[0] || plain(name, 80);
  const dashboardUrl = `${appUrl}/${lang}/dashboard`;
  const companyText = plain(company);

  const html = layout(`  <h2 style="color: #111827;">${escapeHtml(t.subject(companyText))}</h2>
  <p>${escapeHtml(t.hello(firstName))}</p>
  <p>${t.intro(escapeHtml(companyText))}</p>
  <p>${escapeHtml(t.channels)}</p>
${button(dashboardUrl, t.cta)}
  <p style="font-size: 14px; color: #4b5563;">${escapeHtml(t.help)}</p>`);

  const text = [
    t.hello(firstName),
    "",
    t.intro(companyText).replace(/<\/?strong>/g, ""),
    "",
    t.channels,
    "",
    `${t.cta}: ${dashboardUrl}`,
    "",
    t.help,
  ].join("\n");

  return { subject: t.subject(companyText), html, text };
}

export function newOrganizationNotice({
  organizationId,
  company,
  country,
  ownerName,
  ownerEmail,
  locale,
  createdAt,
  appUrl,
}) {
  const companyText = plain(company);
  const countryText = COUNTRY_NAMES[country] || plain(country, 40);
  const adminUrl = `${appUrl}/pt/platform-admin`;
  const when = new Date(createdAt).toLocaleString("pt-PT", {
    timeZone: "Europe/Lisbon",
    dateStyle: "short",
    timeStyle: "short",
  });
  const subject = `[MyDigitalBot] Nova organização à espera de WhatsApp e Teams: ${companyText}`;

  const rows = [
    ["Empresa", companyText],
    ["Organização", `#${organizationId}`],
    ["País", countryText],
    ["Dono", `${plain(ownerName, 80)} <${plain(ownerEmail, 254)}>`],
    ["Língua", locale === "en" ? "Inglês" : "Português"],
    ["Registo", when],
    ["Plano", "Demo (7 dias, a contar do registo)"],
  ];

  const html = layout(`  <h2 style="color: #111827;">Nova organização registada pelo site</h2>
  <p>Uma empresa criou conta sozinha e está <strong>à espera de WhatsApp e Teams</strong>. A Demo já está a contar.</p>
  <table style="border-collapse: collapse; font-size: 14px;">
${rows
  .map(
    ([k, v]) =>
      `    <tr><td style="padding: 4px 16px 4px 0; color: #6b7280;">${escapeHtml(k)}</td><td style="padding: 4px 0;">${escapeHtml(v)}</td></tr>`,
  )
  .join("\n")}
  </table>
${button(adminUrl, "Abrir a Administração")}
  <p style="font-size: 14px; color: #4b5563;">Na Administração, «Ligar WhatsApp» e «Ligar Teams» na linha desta organização. Se a Demo acabar antes de os canais estarem ligados, há o «+7 dias».</p>`);

  const text = [
    "Nova organização registada pelo site, à espera de WhatsApp e Teams.",
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    `Administração: ${adminUrl}`,
  ].join("\n");

  return { subject, html, text };
}
