import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/repos/plans/planPrices.repo", () => ({
  listPublicPlansWithPrices: vi.fn(),
  listPricesForPlan: vi.fn(),
  insertPlanPrice: vi.fn(),
  getPlanPrice: vi.fn(),
  deleteScheduledPlanPrice: vi.fn(),
}));
vi.mock("@/lib/repos/plans/plans.repo", () => ({ getPlanById: vi.fn() }));

import {
  cancelScheduledPlanPrice,
  currentPrice,
  getAdminPlanPrices,
  getPublicPlanPrices,
  nextScheduledPrice,
  setPlanPrice,
} from "@/lib/services/plans/planPrices.service";
import { parseAmountToCents } from "@/lib/billing/amount";

const NOW = new Date("2026-12-18T12:00:00Z");
const price = (id, cents, from) => ({ id, plan_id: 3, amount_cents: cents, currency: "EUR", valid_from: from });

describe("preço em vigor e agendado", () => {
  const prices = [
    price(1, 29900, "2026-01-01T00:00:00Z"),
    price(2, 31900, "2026-06-01T00:00:00Z"),
    price(3, 34900, "2027-02-01T00:00:00Z"),
  ];
  it("em vigor é o mais recente que já começou", () => {
    expect(currentPrice(prices, NOW).id).toBe(2);
  });
  it("o agendado é o próximo no futuro", () => {
    expect(nextScheduledPrice(prices, NOW).id).toBe(3);
  });
  it("o agendado passa a valer no dia", () => {
    expect(currentPrice(prices, new Date("2027-02-01T00:00:01Z")).id).toBe(3);
  });
  it("sem preços, null", () => {
    expect(currentPrice([], NOW)).toBeNull();
  });
});

describe("parseAmountToCents", () => {
  it.each([
    ["299", 29900],
    ["299,90", 29990],
    ["1 599", 159900],
    [299.9, 29990],
    ["0", 0],
  ])("%s → %s", (input, cents) => expect(parseAmountToCents(input)).toBe(cents));
  it.each(["", "abc", "-5", "1,999", "12.3.4"])("recusa %s", (input) =>
    expect(parseAmountToCents(input)).toBeNull(),
  );
});

describe("planos para o site", () => {
  it("usa o preço em vigor, só os públicos", async () => {
    const plans = await getPublicPlanPrices({
      now: NOW,
      deps: {
        listPublicPlansWithPrices: async () => [
          { id: 3, slug: "team", is_public: true, is_featured: true, max_users: 100, max_daily_messages_per_channel: 10, prices: [price(1, 29900, "2026-01-01T00:00:00Z"), price(3, 34900, "2027-02-01T00:00:00Z")] },
          { id: 9, slug: "secret", is_public: false, prices: [] },
        ],
      },
    });
    expect(plans).toEqual([{ slug: "team", users: 100, dailyMessages: 10, priceCents: 29900, featured: true }]);
  });

  it("a Administração vê em vigor, agendado e histórico", async () => {
    const [item] = await getAdminPlanPrices({
      now: NOW,
      deps: {
        listPublicPlansWithPrices: async () => [
          { id: 3, name: "Starter", slug: "team", prices: [price(1, 29900, "2026-01-01T00:00:00Z"), price(3, 34900, "2027-02-01T00:00:00Z")] },
        ],
      },
    });
    expect(item.current.amountCents).toBe(29900);
    expect(item.scheduled.map((p) => p.id)).toEqual([3]);
    expect(item.history.map((p) => p.id)).toEqual([1]);
  });
});

describe("setPlanPrice", () => {
  const plan = { id: 3, name: "Starter", slug: "team" };
  const deps = (over = {}) => ({
    getPlanById: vi.fn(async () => plan),
    insertPlanPrice: vi.fn(async (row) => ({ id: 7, plan_id: row.planId, amount_cents: row.amountCents, currency: "EUR", valid_from: row.validFrom.toISOString() })),
    ...over,
  });

  it("grava já, quando não há data", async () => {
    const d = deps();
    const result = await setPlanPrice({ planId: 3, amount: "319,90", userId: "u1", now: NOW, deps: d });
    expect(result.price.amountCents).toBe(31990);
    expect(d.insertPlanPrice).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 31990, validFrom: NOW, createdBy: "u1" }));
  });

  it("agenda para uma data futura", async () => {
    const d = deps();
    const result = await setPlanPrice({ planId: 3, amount: 349, validFrom: "2027-02-01T00:00:00Z", now: NOW, deps: d });
    expect(result.price.validFrom).toBe("2027-02-01T00:00:00.000Z");
  });

  it("recusa datas passadas, valores inválidos e planos sem preço público", async () => {
    expect(await setPlanPrice({ planId: 3, amount: 349, validFrom: "2026-01-01", now: NOW, deps: deps() })).toEqual({ error: "DATE_IN_PAST" });
    expect(await setPlanPrice({ planId: 3, amount: "abc", now: NOW, deps: deps() })).toEqual({ error: "INVALID_AMOUNT" });
    expect(await setPlanPrice({ planId: 3, amount: "200000", now: NOW, deps: deps() })).toEqual({ error: "INVALID_AMOUNT" });
    expect(await setPlanPrice({ planId: 7, amount: 1, now: NOW, deps: deps({ getPlanById: async () => ({ id: 7, name: "Interno", slug: null }) }) })).toEqual({ error: "PLAN_NOT_PRICED" });
    expect(await setPlanPrice({ planId: 99, amount: 1, now: NOW, deps: deps({ getPlanById: async () => null }) })).toEqual({ error: "PLAN_NOT_FOUND" });
  });
});

describe("Enterprise, sob consulta", () => {
  const enterprise = {
    id: 6, name: "Enterprise", slug: "enterprise", is_public: true, max_users: 5000,
    prices: [price(9, 699000, "2026-01-01T00:00:00Z")],
  };
  const deps = { listPublicPlansWithPrices: async () => [enterprise] };

  it("o site não recebe o preço antigo", async () => {
    const [plan] = await getPublicPlanPrices({ now: NOW, deps });
    expect(plan.priceCents).toBeNull();
  });

  it("a Administração sabe que é sob consulta e não deixa gravar um preço", async () => {
    const [item] = await getAdminPlanPrices({ now: NOW, deps });
    expect(item.quoteOnly).toBe(true);
    const insertPlanPrice = vi.fn();
    expect(
      await setPlanPrice({ planId: 6, amount: 1, now: NOW, deps: { getPlanById: async () => enterprise, insertPlanPrice } }),
    ).toEqual({ error: "PLAN_NOT_PRICED" });
    expect(insertPlanPrice).not.toHaveBeenCalled();
  });
});

describe("cancelar um preço agendado", () => {
  it("só cancela se ainda não estiver em vigor", async () => {
    const future = price(3, 34900, "2027-02-01T00:00:00Z");
    const del = vi.fn(async () => ({ id: 3 }));
    expect(await cancelScheduledPlanPrice(3, { now: NOW, deps: { getPlanPrice: async () => future, deleteScheduledPlanPrice: del } })).toEqual({ ok: true, planId: 3 });
    expect(await cancelScheduledPlanPrice(1, { now: NOW, deps: { getPlanPrice: async () => price(1, 29900, "2026-01-01T00:00:00Z"), deleteScheduledPlanPrice: del } })).toEqual({ error: "PRICE_ALREADY_ACTIVE" });
  });
});
