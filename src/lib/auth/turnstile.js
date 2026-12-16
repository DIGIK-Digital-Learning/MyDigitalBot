import "server-only";

/*
 * Cloudflare Turnstile no registo (#246): confirma que quem preenche o
 * formulário não é um robô. Só fica ativo com TURNSTILE_SECRET_KEY (no
 * servidor) e NEXT_PUBLIC_TURNSTILE_SITE_KEY (no browser); sem as chaves,
 * por exemplo na réplica local, não se verifica.
 */
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function isTurnstileEnabled() {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

export async function verifyTurnstileToken(token, { ip, fetchImpl = fetch } = {}) {
  if (!isTurnstileEnabled()) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;

  const body = new URLSearchParams({
    secret: process.env.TURNSTILE_SECRET_KEY,
    response: token,
  });
  if (ip && ip !== "unknown") body.set("remoteip", ip);

  try {
    const res = await fetchImpl(VERIFY_URL, { method: "POST", body });
    const data = await res.json();
    return data?.success === true;
  } catch {
    return false;
  }
}
