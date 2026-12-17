import { isSignupEnabled } from "@/lib/auth/signupEnabled";

/*
 * Botões «Experimentar grátis» do site: com o registo ligado
 * (NEXT_PUBLIC_SIGNUP_ENABLED=true) vão para o /signup (#246); sem ele
 * continuam a ir para o contacto, com o plano escolhido.
 * A variável entra no build: mudá-la exige um deploy novo.
 */
export function freeTrialHref(planId) {
  if (isSignupEnabled()) return "/signup";
  return { pathname: "/contact", query: { plano: planId } };
}
