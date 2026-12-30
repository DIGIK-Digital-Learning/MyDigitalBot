// @vitest-environment node
import { describe, expect, it } from "vitest";

/* #363: as contas do resumo dos serviços e custos. */
import {
  axisMax,
  buildSummary,
  chartMonths,
  compareMonths,
  monthTotals,
  serviceShares,
} from "@/app/[locale]/(app)/platform-admin/services/lib/summary.helpers";

const service = (id, extra = {}) => ({ id, name: `S${id}`, isActive: true, freeFrom: null, paidFrom: null, ...extra });
const cost = (amountCents, source = "invoice") => ({ amountCents, source });
const totals = (totalCents, extra = {}) => ({ totalCents, missing: 0, hasData: true, ...extra });

describe("total do mês", () => {
  it("separa faturas e estimativas e conta o que falta", () => {
    const services = [service(1), service(2), service(3)];
    expect(monthTotals(services, { 1: cost(2500), 2: cost(1000, "estimate") }, "2026-12")).toEqual({
      month: "2026-12", invoiceCents: 2500, estimateCents: 1000, totalCents: 3500, missing: 1, hasData: true,
    });
  });

  it("não confunde um mês por registar com 0 €", () => {
    expect(monthTotals([service(1)], {}, "2026-12")).toMatchObject({ hasData: false, missing: 1 });
    expect(monthTotals([service(1)], { 1: cost(0) }, "2026-12")).toMatchObject({ hasData: true, totalCents: 0 });
  });

  it("um mês só com serviços gratuitos é mesmo 0 €", () => {
    const free = service(1, { freeFrom: "2026-12" });
    expect(monthTotals([free], {}, "2026-12")).toMatchObject({ hasData: true, missing: 0, totalCents: 0 });
    expect(monthTotals([free], {}, "2026-11")).toMatchObject({ hasData: false, missing: 1 });
  });

  it("conta o custo de um serviço que entretanto ficou inativo", () => {
    expect(monthTotals([service(1, { isActive: false })], { 1: cost(900) }, "2026-10")).toMatchObject({
      totalCents: 900, missing: 0,
    });
  });
});

describe("comparação", () => {
  it("dá a diferença em euros e em percentagem", () => {
    expect(compareMonths(totals(9000), totals(7200))).toEqual({ diffCents: 1800, ratio: 0.25, partial: false });
    expect(compareMonths(totals(3600), totals(7200))).toMatchObject({ diffCents: -3600, ratio: -0.5 });
  });
  it("sobre 0 € não há percentagem", () => {
    expect(compareMonths(totals(1000), totals(0))).toMatchObject({ diffCents: 1000, ratio: null });
  });
  it("não compara com um mês sem valores, e avisa se um estiver incompleto", () => {
    expect(compareMonths(totals(1000), totals(0, { hasData: false }))).toBeNull();
    expect(compareMonths(totals(1000), null)).toBeNull();
    expect(compareMonths(totals(1000), totals(500, { missing: 2 })).partial).toBe(true);
  });
});

it("peso de cada serviço, do maior para o menor, sem os de 0 €", () => {
  const shares = serviceShares([service(1), service(2), service(3), service(4)], { 1: cost(1000), 2: cost(3000), 3: cost(0) }, 4000);
  expect(shares.map(({ id, ratio }) => [id, ratio])).toEqual([[2, 0.75], [1, 0.25]]);
});

it("a janela do gráfico só muda de 12 em 12 meses", () => {
  const ends = (month) => [chartMonths(month, "2026-12").at(0), chartMonths(month, "2026-12").at(-1)];
  expect(ends("2026-12")).toEqual(["2026-01", "2026-12"]);
  expect(ends("2026-01")).toEqual(["2026-01", "2026-12"]);
  expect(ends("2025-12")).toEqual(["2025-01", "2025-12"]);
  expect(ends("2025-01")).toEqual(["2025-01", "2025-12"]);
});

it("o eixo tem sempre um topo redondo, igual ou acima do maior valor", () => {
  expect([0, 100, 8456, 12293, 20000, 20001, 99900].map(axisMax)).toEqual([100, 100, 10000, 20000, 20000, 30000, 100000]);
});

it("no mês mais antigo não inventa uma comparação", () => {
  const summary = buildSummary({
    services: [service(1)], costsByMonth: { "2025-01": { 1: cost(500) } },
    month: "2025-01", latestMonth: "2026-12", firstMonth: "2025-01",
  });
  expect(summary.comparison).toBeNull();
  expect(summary.bars).toHaveLength(12);
  expect(summary.axisMax).toBe(600);
});
