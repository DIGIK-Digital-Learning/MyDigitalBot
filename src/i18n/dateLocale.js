/*
 * Língua para datas e horas. Vem da língua escolhida na app, e não do
 * browser. Em inglês usa-se en-GB: o dia vem antes do mês, como em português.
 */
export function dateLocale(locale) {
  return locale === "en" ? "en-GB" : "pt-PT";
}
