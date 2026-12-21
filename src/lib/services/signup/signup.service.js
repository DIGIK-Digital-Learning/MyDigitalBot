import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { companyDomainOf } from "@/lib/auth/signupDomain";
import { findAuthUserIdByEmail } from "@/lib/repos/organizations/organizationMembers.repo";
import { getPlanByName } from "@/lib/repos/plans/plans.repo";
import {
  hasOrganizationMembership,
  insertSignupOrganization,
  isSignupDomainTaken,
  sendSignupEmail,
} from "@/lib/repos/signup/signup.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { sendEmail } from "@/lib/email/mailjet";
import { newOrganizationNotice, welcomeEmail } from "@/lib/email/signupEmails";

/*
 * Registo de empresas pelo site (#246).
 *
 * 1. requestSignup: o formulário. Não pede palavra-passe: envia o email
 *    «Confirma o teu email», cujo link leva a escolher a palavra-passe. Assim
 *    só o dono do email chega a ter acesso à conta.
 * 2. ensureSignupOrganization: na primeira entrada com o email confirmado,
 *    cria a organização (Demo, sem canais) com a pessoa como dona.
 *
 * A resposta do formulário é a mesma quer o email já tenha conta quer não,
 * para não revelar que contas existem.
 */

export const DEMO_PLAN_NAME = "Demo";

/* Países do formulário e o indicativo que a organização usa por omissão. */
export const SIGNUP_COUNTRIES = {
  PT: "+351",
  ES: "+34",
  FR: "+33",
  GB: "+44",
  IE: "+353",
  DE: "+49",
  IT: "+39",
  NL: "+31",
  BE: "+32",
  CH: "+41",
  LU: "+352",
  BR: "+55",
  AO: "+244",
  MZ: "+258",
  CV: "+238",
  US: "+1",
  OTHER: "+351",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanText(value, max) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function validateSignupInput(input = {}) {
  const email = String(input.email ?? "").trim().toLowerCase();
  const name = cleanText(input.name, 120);
  const company = cleanText(input.company, 120);
  const country = String(input.country ?? "").toUpperCase();
  const locale = input.locale === "en" ? "en" : "pt";

  if (!EMAIL_RE.test(email) || email.length > 254) return { error: "invalid_email" };
  if (name.length < 2) return { error: "invalid_name" };
  if (company.length < 2) return { error: "invalid_company" };
  if (!Object.hasOwn(SIGNUP_COUNTRIES, country)) return { error: "invalid_country" };
  if (input.acceptTerms !== true) return { error: "terms_required" };

  return { value: { email, name, company, country, locale } };
}

const defaultDeps = {
  findAuthUserIdByEmail,
  isSignupDomainTaken,
  sendSignupEmail,
};

/**
 * O formulário de registo. Devolve { ok: true } ou { error }.
 * `origin` é o endereço do site, para o link do email voltar a ele.
 */
export async function requestSignup(input, { origin, now = new Date(), deps } = {}) {
  const d = { ...defaultDeps, ...deps };
  const checked = validateSignupInput(input);
  if (checked.error) return { error: checked.error };

  const { email, name, company, country, locale } = checked.value;

  /* Uma empresa = uma organização: os colegas entram por convite. */
  const domain = companyDomainOf(email);
  if (domain && (await d.isSignupDomainTaken(domain))) {
    return { error: "domain_taken" };
  }

  /* Já tem conta: não se envia nada e a resposta é a mesma. */
  if (await d.findAuthUserIdByEmail(email)) return { ok: true };

  const redirect = new URL(`/${locale}/reset/confirm`, origin);
  redirect.searchParams.set("signup", "1");
  redirect.searchParams.set("next", `/${locale}/dashboard`);

  await d.sendSignupEmail({
    email,
    redirectTo: redirect.toString(),
    data: {
      full_name: name,
      signup: {
        company,
        country,
        locale,
        termsAcceptedAt: now.toISOString(),
      },
    },
  });

  return { ok: true };
}

const ensureDeps = {
  hasOrganizationMembership,
  isSignupDomainTaken,
  getPlanByName,
  insertSignupOrganization,
  recordAuditEvent,
  sendEmail,
};

/**
 * Na primeira entrada depois de confirmar o email, cria a organização do
 * registo. Não faz nada para quem já tem organização, para quem não veio do
 * registo, ou com o email por confirmar. Pode ser chamada várias vezes.
 */
export async function ensureSignupOrganization(
  user,
  { now = new Date(), appUrl, notifyEmail = process.env.SIGNUP_NOTIFY_EMAIL, deps } = {},
) {
  const d = { ...ensureDeps, ...deps };
  const signup = user?.user_metadata?.signup;

  if (!user?.id || !signup || !user.email_confirmed_at) return null;
  if (await d.hasOrganizationMembership(user.id)) return null;

  /* Outra pessoa da mesma empresa registou-se entretanto. */
  const domain = companyDomainOf(user.email);
  if (domain && (await d.isSignupDomainTaken(domain))) {
    return { error: "domain_taken" };
  }

  const demo = await d.getPlanByName(DEMO_PLAN_NAME);
  if (!demo) throw new Error("Demo plan not found");

  const country = Object.hasOwn(SIGNUP_COUNTRIES, signup.country)
    ? signup.country
    : "OTHER";

  const created = await d.insertSignupOrganization({
    name: String(signup.company || user.email).slice(0, 120),
    ownerUserId: user.id,
    planId: demo.id,
    planStartedAt: now.toISOString(),
    locale: signup.locale === "en" ? "en" : "pt",
    phoneCountryCode: SIGNUP_COUNTRIES[country],
    signupDomain: domain,
  });

  if (created.duplicate) return null;

  /* No histórico, feito pela própria pessoa que se registou. */
  await d.recordAuditEvent(
    { orgId: created.organization.id, user: { id: user.id, email: user.email } },
    {
      action: AUDIT_ACTIONS.ORGANIZATION_CREATED,
      entityType: "organization",
      entityId: created.organization.id,
      entityLabel: created.organization.name,
      details: { source: "signup", country },
    },
  );

  await sendSignupEmails(d, {
    organization: created.organization,
    user,
    signup,
    country,
    now,
    appUrl,
    notifyEmail,
  });

  return { organization: created.organization };
}

/*
 * Email de boas-vindas ao dono e aviso à DIGIK (#248 parte 2). Uma falha
 * aqui não desfaz o registo: a organização já existe e aparece na
 * Administração como «À espera».
 */
async function sendSignupEmails(d, { organization, user, signup, country, now, appUrl, notifyEmail }) {
  const base = String(appUrl || "https://www.mydigitalbot.com").replace(/\/$/, "");
  const locale = signup.locale === "en" ? "en" : "pt";
  const name = user.user_metadata?.full_name || user.email;

  const jobs = [
    {
      kind: "welcome",
      to: { email: user.email, name },
      ...welcomeEmail({ locale, name, company: organization.name, appUrl: base }),
    },
  ];

  if (notifyEmail) {
    jobs.push({
      kind: "notice",
      to: { email: notifyEmail },
      replyTo: user.email,
      ...newOrganizationNotice({
        organizationId: organization.id,
        company: organization.name,
        country,
        ownerName: name,
        ownerEmail: user.email,
        locale,
        createdAt: now,
        appUrl: base,
      }),
    });
  }

  for (const job of jobs) {
    try {
      await d.sendEmail({
        to: job.to,
        subject: job.subject,
        html: job.html,
        text: job.text,
        replyTo: job.replyTo,
        customId: `signup-${job.kind}-${organization.id}`,
      });
    } catch (error) {
      console.error("[Signup] email failed", {
        kind: job.kind,
        organizationId: organization.id,
        message: error?.message || String(error),
      });
    }
  }
}
