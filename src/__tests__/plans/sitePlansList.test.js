import { describe, expect, it } from "vitest";

import { PLANS, getPlan, isOnQuote, largestPricedPlan } from "@/app/[locale]/(marketing)/pricing/plans";
import { isQuotePlan } from "@/lib/plans/quotePlans";

describe("planos do site", () => {
  it("só os planos sob consulta estão sem preço na lista de reserva", () => {
    for (const plan of PLANS) expect(isOnQuote(plan)).toBe(isQuotePlan(plan.id));
    expect(isOnQuote(getPlan("enterprise"))).toBe(true);
    expect(isOnQuote(getPlan("free"))).toBe(false);
  });

  it("o maior plano com preço é o que vem antes do sob consulta", () => {
    expect(largestPricedPlan(PLANS).id).toBe("organization");
  });
});
