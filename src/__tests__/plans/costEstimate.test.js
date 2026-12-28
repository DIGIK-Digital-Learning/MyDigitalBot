import { describe, expect, it } from "vitest";

import { estimateMonthlyCost, priceVerdict } from "@/lib/billing/costEstimate";

/* #332: tem de dar o mesmo que a folha de custos de dezembro de 2026. */
const plan = (users) => ({
  users,
  dailyMessagesPerChannel: 10,
  collaboratorWeeklyMessages: 100,
});

describe("estimateMonthlyCost", () => {
  it.each([
    ["Starter", 100, 50339, 193428],
    ["Growth", 500, 253878, 969324],
    ["Pro", 1000, 508303, 1939193],
  ])("%s (%i pessoas) bate certo com a folha", (_name, users, typicalCents, maxCents) => {
    expect(estimateMonthlyCost(plan(users))).toEqual({ typicalCents, maxCents });
  });

  it("sem utilizadores não há estimativa", () => {
    expect(estimateMonthlyCost(plan(null))).toEqual({ typicalCents: null, maxCents: null });
  });

  it("sem limite de mensagens não há custo máximo", () => {
    const cost = estimateMonthlyCost({ ...plan(100), dailyMessagesPerChannel: null });
    expect(cost).toEqual({ typicalCents: 50339, maxCents: null });
  });

  it("limites mais baixos do que o uso típico baixam o custo típico", () => {
    const low = estimateMonthlyCost({ ...plan(100), collaboratorWeeklyMessages: 7 });
    expect(low.typicalCents).toBeLessThan(50339);
    expect(low.maxCents).toBeGreaterThanOrEqual(low.typicalCents);
  });
});

describe("priceVerdict", () => {
  const cost = { typicalCents: 50000, maxCents: 190000 };
  it.each([
    [24309, "loss"],
    [50000, "risk"],
    [190000, "ok"],
    [null, null],
  ])("%s cêntimos → %s", (net, verdict) => expect(priceVerdict(net, cost)).toBe(verdict));

  it("sem máximo conhecido nunca diz que cobre tudo", () => {
    expect(priceVerdict(9999999, { typicalCents: 1, maxCents: null })).toBe("risk");
    expect(priceVerdict(100, { typicalCents: null, maxCents: null })).toBeNull();
  });
});
