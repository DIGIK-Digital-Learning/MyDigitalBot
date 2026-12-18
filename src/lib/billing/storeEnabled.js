/*
 * Interruptor da loja («Plano e pagamento»). Desligado, a página não existe,
 * o menu não a mostra e as rotas /api/billing respondem 404. Liga-se na
 * Vercel com NEXT_PUBLIC_STORE_ENABLED=true (é preciso um deploy novo).
 */
export function isStoreEnabled() {
  return process.env.NEXT_PUBLIC_STORE_ENABLED === "true";
}
