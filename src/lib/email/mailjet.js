import "server-only";

/*
 * Envio de emails da app pelo Mailjet (API v3.1), sem bibliotecas (#248).
 *
 * Os emails de autenticação (convite, palavra-passe, confirmar email) não
 * passam aqui: é o Supabase que os envia. Aqui ficam os da loja.
 *
 * Variáveis: MAILJET_API_KEY e MAILJET_SECRET_KEY (subconta «App
 * MyDigitalBot»). MAILJET_SANDBOX=true valida o email no Mailjet sem o
 * enviar (réplica e testes). Sem chaves, não envia e não dá erro.
 */
const SEND_URL = "https://api.mailjet.com/v3.1/send";

export const DEFAULT_FROM = Object.freeze({
  email: "support@mydigitalbot.com",
  name: "MyDigitalBot",
});

// O domínio mydigitalbot.com não tem caixa de correio (sem MX): as respostas
// vão para uma caixa da DIGIK que alguém lê.
export const DEFAULT_REPLY_TO = "geral@digik.pt";

export function isMailjetConfigured(env = process.env) {
  return Boolean(env.MAILJET_API_KEY && env.MAILJET_SECRET_KEY);
}

/**
 * Envia um email. Devolve { sent: true }, { skipped: true } sem chaves, ou
 * lança um erro se o Mailjet recusar (quem chama decide se o engole).
 */
export async function sendEmail(
  { to, subject, html, text, customId, replyTo },
  { env = process.env, fetchImpl = fetch } = {},
) {
  if (!isMailjetConfigured(env)) {
    console.warn("[Email] Mailjet not configured; email skipped", { customId });
    return { skipped: true };
  }

  const recipients = (Array.isArray(to) ? to : [to])
    .filter((r) => r?.email)
    .map((r) => ({ Email: r.email, ...(r.name ? { Name: r.name } : {}) }));
  if (!recipients.length) throw new Error("Email without recipients");

  const message = {
    From: { Email: DEFAULT_FROM.email, Name: DEFAULT_FROM.name },
    To: recipients,
    Subject: subject,
    TextPart: text,
    HTMLPart: html,
    ...(customId ? { CustomID: customId } : {}),
    ReplyTo: { Email: replyTo || DEFAULT_REPLY_TO },
  };

  const auth = Buffer.from(
    `${env.MAILJET_API_KEY}:${env.MAILJET_SECRET_KEY}`,
  ).toString("base64");

  const res = await fetchImpl(SEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      SandboxMode: env.MAILJET_SANDBOX === "true",
      Messages: [message],
    }),
  });

  const data = await res.json().catch(() => null);
  const status = data?.Messages?.[0]?.Status;
  if (!res.ok || status !== "success") {
    const detail = data?.Messages?.[0]?.Errors?.[0]?.ErrorMessage || data?.ErrorMessage;
    throw new Error(`Mailjet send failed (${res.status}): ${detail || "unknown"}`);
  }

  const sandbox = env.MAILJET_SANDBOX === "true";
  console.info("[Email] accepted by Mailjet", { customId, sandbox });
  return { sent: true, sandbox };
}
