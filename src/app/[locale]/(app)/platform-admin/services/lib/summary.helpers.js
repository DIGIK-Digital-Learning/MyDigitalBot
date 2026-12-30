import { addMonths, monthCount } from "@/lib/platform/serviceCosts";

import { splitServices } from "./services.helpers";

/* Contas do resumo (#363). Tudo em cêntimos de euro, sem IVA. */

export const CHART_MONTHS = 12;

/*
 * O que se gastou num mês. `hasData` é falso quando ainda não há nenhum valor
 * e há valores por registar: aí não se sabe o total, e não se diz 0 €.
 */
export function monthTotals(services, costs, month) {
  const { missing } = splitServices(services, costs, month);
  const items = Object.values(costs);
  const sum = (source) =>
    items.reduce((total, cost) => total + (cost.source === source ? cost.amountCents : 0), 0);
  const invoiceCents = sum("invoice");
  const estimateCents = sum("estimate");
  return {
    month,
    invoiceCents,
    estimateCents,
    totalCents: invoiceCents + estimateCents,
    missing,
    hasData: items.length > 0 || missing === 0,
  };
}

/*
 * Diferença para o mês anterior, ou null se um dos dois não tiver valores.
 * `ratio` é null quando o anterior foi 0 €: não há percentagem sobre zero.
 * `partial`: faltam valores num dos meses, por isso a diferença pode mudar.
 */
export function compareMonths(current, previous) {
  if (!current.hasData || !previous?.hasData) return null;
  const diffCents = current.totalCents - previous.totalCents;
  return {
    diffCents,
    ratio: previous.totalCents ? diffCents / previous.totalCents : null,
    partial: current.missing > 0 || previous.missing > 0,
  };
}

/* O peso de cada serviço no total do mês, do maior para o menor. */
export function serviceShares(services, costs, totalCents) {
  return services
    .filter((service) => costs[service.id]?.amountCents > 0)
    .map((service) => {
      const { amountCents } = costs[service.id];
      return { id: service.id, name: service.name, amountCents, ratio: amountCents / totalCents };
    })
    .sort((a, b) => b.amountCents - a.amountCents || a.name.localeCompare(b.name));
}

/*
 * Os 12 meses do gráfico, do mais antigo para o mais recente. A janela só
 * muda ao passar para o ano anterior, para as barras não andarem a cada clique.
 */
export function chartMonths(month, latest) {
  const pagesBack = Math.floor((monthCount(month, latest) - 1) / CHART_MONTHS);
  const last = addMonths(latest, -pagesBack * CHART_MONTHS);
  return Array.from({ length: CHART_MONTHS }, (_, index) =>
    addMonths(last, index - CHART_MONTHS + 1),
  );
}

/* Topo do eixo: um valor redondo, com metade também redonda. */
export function axisMax(cents) {
  const euros = Math.max(cents / 100, 1);
  const power = 10 ** Math.floor(Math.log10(euros));
  return [1, 2, 3, 4, 6, 8, 10].find((step) => step * power >= euros) * power * 100;
}

/** Tudo o que o resumo mostra. `costsByMonth`: mês → serviço → custo. */
export function buildSummary({ services, costsByMonth, month, latestMonth, firstMonth }) {
  const totalsOf = (item) => monthTotals(services, costsByMonth[item] ?? {}, item);
  const current = totalsOf(month);
  const previousMonth = addMonths(month, -1);
  /* Antes do primeiro mês pedido ao servidor não se sabe o que houve. */
  const previous = previousMonth >= firstMonth ? totalsOf(previousMonth) : null;
  const bars = chartMonths(month, latestMonth).map(totalsOf);
  return {
    current,
    previousMonth,
    comparison: compareMonths(current, previous),
    shares: serviceShares(services, costsByMonth[month] ?? {}, current.totalCents),
    bars,
    axisMax: axisMax(Math.max(...bars.map((bar) => bar.totalCents))),
  };
}
