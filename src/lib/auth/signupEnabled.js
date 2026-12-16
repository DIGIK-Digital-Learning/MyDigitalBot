/*
 * Interruptor do registo pelo site (#246). Desligado, a página /signup não
 * existe e o login não mostra «Criar conta». Liga-se na Vercel com
 * NEXT_PUBLIC_SIGNUP_ENABLED=true (é preciso um deploy novo para mudar).
 */
export function isSignupEnabled() {
  return process.env.NEXT_PUBLIC_SIGNUP_ENABLED === "true";
}
