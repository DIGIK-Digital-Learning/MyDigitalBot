import { describe, expect, it } from "vitest";

import { COUNTRY_CODES, countryOptions } from "@/lib/billing/countries";

function nameOf(locale, code) {
  return countryOptions(locale).find((country) => country.code === code)?.name;
}

describe("países da faturação", () => {
  it("em português, usa os nomes de Portugal e não os do Brasil", () => {
    expect(nameOf("pt", "PL")).toBe("Polónia");
    expect(nameOf("pt", "IR")).toBe("Irão");
    expect(nameOf("pt", "VN")).toBe("Vietname");
  });

  it("em inglês, usa os nomes em inglês", () => {
    expect(nameOf("en", "PL")).toBe("Poland");
  });

  it("tem todos os países, com Portugal primeiro", () => {
    const options = countryOptions("pt");
    expect(options).toHaveLength(COUNTRY_CODES.length);
    expect(options[0].code).toBe("PT");
  });
});
