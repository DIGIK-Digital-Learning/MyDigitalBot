import { describe, expect, it } from "vitest";

import { isEuCountry } from "@/lib/billing/countries";
import { chargeFor, netFromGross, taxTreatmentForCountry } from "@/lib/billing/vat";

describe("IVA dos preços (preços com IVA, 18/12)", () => {
  it("tira o IVA de 23% ao preço com IVA", () => {
    expect(netFromGross(29900)).toBe(24309);
    expect(netFromGross(89900)).toBe(73089);
    expect(netFromGross(0)).toBe(0);
  });

  it("em Portugal cobra-se o preço com IVA, com a base e o IVA separados", () => {
    expect(chargeFor(29900, "pt_vat")).toEqual({
      amountCents: 29900,
      netCents: 24309,
      vatCents: 5591,
      vatRate: 23,
    });
  });

  it("na UE (autoliquidação) e fora da UE cobra-se sem IVA", () => {
    for (const tax of ["eu_reverse_charge", "outside_eu"]) {
      expect(chargeFor(29900, tax)).toEqual({ amountCents: 24309, netCents: 24309, vatCents: 0, vatRate: 0 });
    }
  });

  it("o regime provável vem do país", () => {
    expect(taxTreatmentForCountry("PT", isEuCountry)).toBe("pt_vat");
    expect(taxTreatmentForCountry("ES", isEuCountry)).toBe("eu_reverse_charge");
    expect(taxTreatmentForCountry("US", isEuCountry)).toBe("outside_eu");
  });
});
