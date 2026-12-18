import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/admin", () => ({ getSupabaseAdminClient: vi.fn() }));
vi.mock("@/lib/services/audit/recordAuditEvent", () => ({
  recordSystemAuditEvent: vi.fn(),
}));

import {
  isValidPortugueseNif,
  validateBillingProfile,
} from "@/lib/billing/billingProfile";
import {
  getPaymentProvider,
  simulatedProvider,
} from "@/lib/billing/paymentProviders";
import {
  confirmPlanPurchase,
  endPurchasedPlan,
  failPlanPurchase,
  startPlanPurchase,
} from "@/lib/services/billing/planPurchase.service";

const BILLING = {
  company_name: "Empresa Exemplo, Lda.",
  vat_number: "123456789",
  address: "Rua das Flores, 10",
  postal_code: "1000-001",
  city: "Lisboa",
  country: "PT",
};

describe("dados de faturação", () => {
  it("valida o NIF português pelo dígito de controlo", () => {
    expect(isValidPortugueseNif("123456789")).toBe(true);
    expect(isValidPortugueseNif("123456780")).toBe(false);
    expect(isValidPortugueseNif("12345678")).toBe(false);
  });

  it("em Portugal pede NIF e código postal 0000-000", () => {
    expect(validateBillingProfile(BILLING).profile).toMatchObject({ vat_number: "123456789" });
    expect(validateBillingProfile({ ...BILLING, vat_number: "" }).errors).toEqual({
      vat_number: "required",
    });
    expect(validateBillingProfile({ ...BILLING, postal_code: "1000" }).errors).toEqual({
      postal_code: "invalid",
    });
  });

  it("fora de Portugal o NIF é opcional", () => {
    const { profile } = validateBillingProfile({
      ...BILLING,
      country: "es",
      vat_number: "",
      postal_code: "28001",
    });
    expect(profile).toMatchObject({ country: "ES", vat_number: null });
  });
});

describe("fornecedor de pagamento", () => {
  it("sem PAYMENT_PROVIDER usa o simulado, mas nunca na produção da Vercel", () => {
    expect(getPaymentProvider({}).provider).toBe(simulatedProvider);
    expect(getPaymentProvider({ VERCEL_ENV: "preview" }).provider).toBe(simulatedProvider);
    expect(getPaymentProvider({ VERCEL_ENV: "production" })).toEqual({
      error: "PAYMENT_PROVIDER_NOT_CONFIGURED",
    });
    expect(getPaymentProvider({ PAYMENT_PROVIDER: "outro" })).toEqual({
      error: "PAYMENT_PROVIDER_UNKNOWN",
    });
  });
});

function purchaseDeps(overrides = {}) {
  const plan = { id: 3, name: "Starter", level: 1 };
  return {
    getPurchasablePlan: vi.fn(async (id) => (Number(id) === 3 ? plan : null)),
    getOrganizationPlan: vi.fn(async () => ({ id: 9, plan: { id: 2, name: "Demo", duration_days: 7 } })),
    getPaymentProvider: vi.fn(() => ({
      provider: {
        name: "simulated",
        createCheckout: vi.fn(async ({ purchase, successUrl }) => ({
          providerRef: `sim_${purchase.id}`,
          redirectUrl: `/pay/${purchase.id}?ok=${encodeURIComponent(successUrl)}`,
        })),
      },
    })),
    upsertBillingProfile: vi.fn(async (_orgId, profile) => profile),
    insertPurchase: vi.fn(async (row) => ({ id: 41, ...row })),
    setPurchaseProviderRef: vi.fn(),
    ...overrides,
  };
}

describe("começar a compra", () => {
  it("grava a faturação e a compra, e devolve o link do fornecedor", async () => {
    const deps = purchaseDeps();
    const result = await startPlanPurchase({
      orgId: 9,
      planId: 3,
      billing: BILLING,
      userId: "u1",
      origin: "https://app.test",
      locale: "pt",
      deps,
    });

    expect(result).toEqual({
      purchaseId: 41,
      redirectUrl: `/pay/41?ok=${encodeURIComponent("https://app.test/settings/plan?purchase=41&result=success")}`,
    });
    expect(deps.insertPurchase).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: 9, planId: 3, provider: "simulated", requestedBy: "u1" }),
    );
    expect(deps.setPurchaseProviderRef).toHaveBeenCalledWith(41, "sim_41");
  });

  it("recusa planos que não estão à venda e faturação inválida, sem gravar nada", async () => {
    const deps = purchaseDeps();
    await expect(startPlanPurchase({ orgId: 9, planId: 6, billing: BILLING, deps })).resolves.toEqual({
      error: "PLAN_NOT_PURCHASABLE",
    });
    const invalid = await startPlanPurchase({
      orgId: 9,
      planId: 3,
      billing: { ...BILLING, vat_number: "123456780" },
      deps,
    });
    expect(invalid).toEqual({ error: "INVALID_BILLING", fields: { vat_number: "invalid" } });
    expect(deps.insertPurchase).not.toHaveBeenCalled();
  });

  it("sem fornecedor configurado (produção sem Stripe) não grava nada", async () => {
    const deps = purchaseDeps({
      getPaymentProvider: vi.fn(() => ({ error: "PAYMENT_PROVIDER_NOT_CONFIGURED" })),
    });
    await expect(startPlanPurchase({ orgId: 9, planId: 3, billing: BILLING, deps })).resolves.toEqual({
      error: "PAYMENT_PROVIDER_NOT_CONFIGURED",
    });
    expect(deps.upsertBillingProfile).not.toHaveBeenCalled();
  });
});

function settleDeps({ status = "pending" } = {}) {
  let current = { id: 41, organization_id: 9, plan_id: 3, status, provider: "stripe" };
  return {
    getPurchase: vi.fn(async () => current),
    findPurchaseByProviderRef: vi.fn(async () => current),
    settlePendingPurchase: vi.fn(async (_id, { status: next }) => {
      if (current.status !== "pending") return null;
      current = { ...current, status: next };
      return current;
    }),
    getOrganizationPlan: vi.fn(async () => ({ plan: { name: "Demo" } })),
    getPlanById: vi.fn(async (id) => (id === 2 ? { id: 2, name: "Demo", duration_days: 7 } : { id, name: "Starter" })),
    getPlanByName: vi.fn(async () => ({ id: 2, name: "Demo" })),
    setOrganizationPlan: vi.fn(),
    setOrganizationPlanStart: vi.fn(),
    recordSystemAuditEvent: vi.fn(),
  };
}

describe("confirmar e falhar a compra", () => {
  it("confirmar muda o plano uma só vez, mesmo que o aviso se repita", async () => {
    const deps = settleDeps();
    const ref = { provider: "stripe", providerRef: "cs_123" };

    const first = await confirmPlanPurchase(ref, { deps });
    const second = await confirmPlanPurchase(ref, { deps });

    expect(first).toMatchObject({ ok: true, purchase: { status: "paid" } });
    expect(second).toMatchObject({ ok: true, alreadySettled: true });
    expect(deps.setOrganizationPlan).toHaveBeenCalledTimes(1);
    expect(deps.setOrganizationPlan).toHaveBeenCalledWith(9, 3, expect.any(Object));
    expect(deps.recordSystemAuditEvent).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ details: expect.objectContaining({ from: "Demo", to: "Starter", via: "purchase" }) }),
    );
  });

  it("falhar não muda o plano, e uma compra falhada já não pode ser confirmada", async () => {
    const deps = settleDeps();
    await expect(failPlanPurchase({ purchaseId: 41 }, { reason: "card_declined", deps })).resolves.toMatchObject({
      ok: true,
    });
    await expect(confirmPlanPurchase({ purchaseId: 41 }, { deps })).resolves.toEqual({
      error: "PURCHASE_NOT_PENDING",
      status: "failed",
    });
    expect(deps.setOrganizationPlan).not.toHaveBeenCalled();
  });

  it("compra desconhecida", async () => {
    const deps = { ...settleDeps(), getPurchase: vi.fn(async () => null) };
    await expect(confirmPlanPurchase({ purchaseId: 99 }, { deps })).resolves.toEqual({
      error: "PURCHASE_NOT_FOUND",
    });
  });

  it("o fim da subscrição põe a organização numa Demo já terminada", async () => {
    const deps = settleDeps();
    const now = new Date("2027-01-20T10:00:00Z");
    await expect(endPurchasedPlan(9, { reason: "canceled", now, deps })).resolves.toEqual({ ok: true });
    expect(deps.setOrganizationPlan).toHaveBeenCalledWith(9, 2, { now });
    expect(deps.setOrganizationPlanStart).toHaveBeenCalledWith(9, new Date("2027-01-13T10:00:00Z"));
  });
});
