/*
 * Domínio do email no registo (#246).
 *
 * Um domínio de empresa (@empresa.pt) = uma organização: a segunda pessoa da
 * mesma empresa pede ao administrador que a convide para a Equipa. Os
 * domínios de email pessoal não têm esta regra (cada conta confirmada cria a
 * sua Demo).
 */

export const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "hotmail.pt",
  "outlook.com",
  "outlook.pt",
  "live.com",
  "live.com.pt",
  "msn.com",
  "yahoo.com",
  "yahoo.com.br",
  "yahoo.es",
  "yahoo.fr",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "gmx.net",
  "zoho.com",
  "mail.com",
  "sapo.pt",
  "clix.pt",
  "netcabo.pt",
  "iol.pt",
  "portugalmail.pt",
  "mail.pt",
  "uol.com.br",
  "bol.com.br",
  "terra.com.br",
]);

export function emailDomain(email) {
  const value = String(email ?? "").trim().toLowerCase();
  const at = value.lastIndexOf("@");
  return at > 0 ? value.slice(at + 1) : "";
}

export function isPersonalEmailDomain(domain) {
  return PERSONAL_EMAIL_DOMAINS.has(String(domain ?? "").toLowerCase());
}

/* O domínio que conta para a regra «uma organização», ou null se é pessoal. */
export function companyDomainOf(email) {
  const domain = emailDomain(email);
  if (!domain || isPersonalEmailDomain(domain)) return null;
  return domain;
}
