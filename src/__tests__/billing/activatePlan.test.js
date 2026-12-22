import { describe, expect, it } from "vitest";

import { activatePlanTarget } from "@/lib/billing/activatePlan";

describe("activatePlanTarget: para onde vai o «Ativar plano»", () => {
  it("com a loja ligada, Definições → Plano e pagamento", () => {
    expect(activatePlanTarget(true)).toEqual({ href: "/settings/plan", external: false });
  });

  it("sem a loja, um email para o geral@digik.pt (nunca a página de preços)", () => {
    const target = activatePlanTarget(false);
    expect(target.external).toBe(true);
    expect(target.href).toMatch(/^mailto:geral@digik\.pt\?subject=/);
    expect(target.href).not.toContain("pricing");
  });
});
