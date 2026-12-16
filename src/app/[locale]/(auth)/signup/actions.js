"use server";

import { headers } from "next/headers";

import { consumeAuthAttempt, getClientIp } from "@/lib/auth/authRateLimit";
import { isSignupEnabled } from "@/lib/auth/signupEnabled";
import { verifyTurnstileToken } from "@/lib/auth/turnstile";
import { requestSignup } from "@/lib/services/signup/signup.service";

/* Os erros que o formulário sabe mostrar; o resto é «Tenta outra vez». */
const SHOWN_ERRORS = new Set([
  "invalid_email",
  "invalid_name",
  "invalid_company",
  "invalid_country",
  "terms_required",
  "domain_taken",
  "captcha_failed",
]);

async function getRequestOrigin(headerStore) {
  const origin = headerStore.get("origin");
  if (origin) return new URL(origin).origin;

  const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") || "https";
  return new URL(`${proto}://${host}`).origin;
}

/*
 * Registo de uma empresa (#246). Não revela se o email já tem conta: nesse
 * caso a resposta é a mesma e não sai nenhum email.
 */
export async function submitSignup(input = {}) {
  if (!isSignupEnabled()) return { error: "disabled" };

  const email = String(input.email ?? "").trim().toLowerCase();

  try {
    const headerStore = await headers();

    const allowed = await consumeAuthAttempt("signup", email);
    if (!allowed) return { error: "too_many" };

    const human = await verifyTurnstileToken(input.captchaToken, {
      ip: getClientIp(headerStore),
    });
    if (!human) return { error: "captcha_failed" };

    const result = await requestSignup(
      {
        email,
        name: input.name,
        company: input.company,
        country: input.country,
        locale: input.locale,
        acceptTerms: input.acceptTerms === true,
      },
      { origin: await getRequestOrigin(headerStore) },
    );

    if (result.error) {
      return { error: SHOWN_ERRORS.has(result.error) ? result.error : "failed" };
    }
    return { ok: true };
  } catch (error) {
    console.error("[Signup] request failed", error?.message || String(error));
    return { error: "failed" };
  }
}
