import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/admin", () => ({ getSupabaseAdminClient: vi.fn() }));
vi.mock("@/lib/services/audit/recordAuditEvent", () => ({
  recordSystemAuditEvent: vi.fn(),
}));

import {
  isValidPortugueseNif,
  normalizeEuVatNumber,
  taxTreatment,
  validateBillingProfile,
} from "@/lib/billing/billingProfile";
import { checkEuVatNumber } from "@/lib/billing/vies";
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

  it("noutro país da UE o NIF europeu é obrigatório e fica com o prefixo do país", () => {
    const spain = { ...BILLING, country: "ES", postal_code: "28001" };
    expect(validateBillingProfile({ ...spain, vat_number: "" }).errors).toEqual({
      vat_number: "required",
    });
    expect(validateBillingProfile({ ...spain, vat_number: "b-12.345.678" }).profile).toMatchObject({
      vat_number: "ESB12345678",
    });
    expect(normalizeEuVatNumber("GR", "GR 123456789")).toBe("EL123456789");
    expect(normalizeEuVatNumber("DE", "x")).toBeNull();
  });

  it("fora da UE o número fiscal é opcional e o código postal depende do país", () => {
    const { profile } = validateBillingProfile({
      ...BILLING,
      country: "br",
      vat_number: "",
      postal_code: "01310-100",
      region: "São Paulo",
    });
    expect(profile).toMatchObject({ country: "BR", vat_number: null, region: "São Paulo" });
    expect(validateBillingProfile({ ...BILLING, country: "US", vat_number: "", postal_code: "" }).errors).toEqual({
      postal_code: "required",
    });
    expect(
      validateBillingProfile({ ...BILLING, country: "AE", vat_number: "", postal_code: "" }).profile,
    ).toMatchObject({ postal_code: null });
    expect(validateBillingProfile({ ...BILLING, country: "ZZ" }).errors).toEqual({ country: "required" });
  });

  it("o regime de IVA vem do país", () => {
    expect(taxTreatment({ country: "PT" })).toBe("pt_vat");
    expect(taxTreatment({ country: "FR" })).toBe("eu_reverse_charge");
    expect(taxTreatment({ country: "GB" })).toBe("outside_eu");
  });
});

describe("VIES", () => {
  const reply = (body, ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }));

  it("válido, inválido e indisponível", async () => {
    await expect(
      checkEuVatNumber("ES", "ESB12345678", { fetchImpl: reply({ valid: true, name: "EMPRESA SL" }) }),
    ).resolves.toEqual({ valid: true, name: "EMPRESA SL" });
    await expect(
      checkEuVatNumber("ES", "ESB12345678", { fetchImpl: reply({ valid: false, userError: "INVALID" }) }),
    ).resolves.toEqual({ valid: false });
    await expect(
      checkEuVatNumber("ES", "ESB12345678", { fetchImpl: reply({ valid: false, userError: "MS_UNAVAILABLE" }) }),
    ).resolves.toEqual({ unavailable: true });
    await expect(checkEuVatNumber("ES", "ESB12345678", { fetchImpl: reply(null, false) })).resolves.toEqual({
      unavailable: true,
    });
  });

  it("pede ao VIES com o código do país e o número sem prefixo (Grécia = EL)", async () => {
    const fetchImpl = reply({ valid: true, name: "---" });
    await expect(checkEuVatNumber("GR", "EL123456789", { fetchImpl })).resolves.toEqual({ valid: true, name: null });
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ countryCode: "EL", vatNumber: "123456789" });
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
    checkEuVatNumber: vi.fn(async () => ({ valid: true, name: "EMPRESA SL" })),
    getCurrentPlanPrice: vi.fn(async () => ({ id: 1, amount_cents: 29900 })),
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
      customerEmail: "dono@empresa.test",
      origin: "https://app.test",
      locale: "pt",
      deps,
    });

    expect(result).toEqual({
      purchaseId: 41,
      redirectUrl: `/pay/41?ok=${encodeURIComponent("https://app.test/settings/plan?purchase=41&result=success")}`,
    });
    expect(deps.insertPurchase).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 9,
        planId: 3,
        provider: "simulated",
        requestedBy: "u1",
        customerEmail: "dono@empresa.test",
        taxTreatment: "pt_vat",
        currency: "EUR",
        amountCents: 29900,
      }),
    );
    expect(deps.checkEuVatNumber).not.toHaveBeenCalled();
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

  it("empresa noutro país da UE: NIF confirmado no VIES e autoliquidação", async () => {
    const deps = purchaseDeps();
    const spain = { ...BILLING, country: "ES", vat_number: "B12345678", postal_code: "28001", city: "Madrid" };
    await startPlanPurchase({ orgId: 9, planId: 3, billing: spain, deps });
    expect(deps.checkEuVatNumber).toHaveBeenCalledWith("ES", "ESB12345678");
    expect(deps.insertPurchase).toHaveBeenCalledWith(
      expect.objectContaining({
        taxTreatment: "eu_reverse_charge",
        billing: expect.objectContaining({ vies_name: "EMPRESA SL" }),
        /* 299 € com IVA → 243,09 € sem IVA (autoliquidação). */
        amountCents: 24309,
      }),
    );
  });

  it("NIF europeu que não existe no VIES, ou VIES em baixo: não grava nada", async () => {
    const spain = { ...BILLING, country: "ES", vat_number: "B12345678", postal_code: "28001" };
    const invalid = purchaseDeps({ checkEuVatNumber: vi.fn(async () => ({ valid: false })) });
    await expect(startPlanPurchase({ orgId: 9, planId: 3, billing: spain, deps: invalid })).resolves.toEqual({
      error: "INVALID_BILLING",
      fields: { vat_number: "notInVies" },
    });
    const down = purchaseDeps({ checkEuVatNumber: vi.fn(async () => ({ unavailable: true })) });
    await expect(startPlanPurchase({ orgId: 9, planId: 3, billing: spain, deps: down })).resolves.toEqual({
      error: "VIES_UNAVAILABLE",
    });
    expect(invalid.insertPurchase).not.toHaveBeenCalled();
    expect(down.upsertBillingProfile).not.toHaveBeenCalled();
  });

  it("empresa fora da UE: sem VIES e sem IVA português", async () => {
    const deps = purchaseDeps();
    const uk = { ...BILLING, country: "GB", vat_number: "", postal_code: "SW1A 1AA", city: "London" };
    await startPlanPurchase({ orgId: 9, planId: 3, billing: uk, deps });
    expect(deps.checkEuVatNumber).not.toHaveBeenCalled();
    expect(deps.insertPurchase).toHaveBeenCalledWith(
      expect.objectContaining({ taxTreatment: "outside_eu", amountCents: 24309 }),
    );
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
  let current = {
    id: 41,
    organization_id: 9,
    plan_id: 3,
    status,
    provider: "stripe",
    provider_subscription_id: null,
    plan_applied_at: null,
    ended_at: null,
  };
  return {
    getPurchase: vi.fn(async () => current),
    findPurchaseByProviderRef: vi.fn(async () => current),
    settlePendingPurchase: vi.fn(async (_id, { status: next, subscriptionId = null }) => {
      if (current.status !== "pending") return null;
      current = {
        ...current,
        status: next,
        ...(next === "paid" && subscriptionId ? { provider_subscription_id: subscriptionId } : {}),
      };
      return current;
    }),
    markPurchasePlanApplied: vi.fn(async (_id, { subscriptionId = null, now = new Date() } = {}) => {
      if (current.plan_applied_at) return null;
      current = {
        ...current,
        plan_applied_at: now.toISOString(),
        ...(subscriptionId ? { provider_subscription_id: subscriptionId } : {}),
      };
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

  it("guarda a subscrição do fornecedor e regista que o plano mudou", async () => {
    const deps = settleDeps();
    const result = await confirmPlanPurchase(
      { provider: "stripe", providerRef: "cs_123" },
      { subscriptionId: "sub_1", deps },
    );
    expect(result.purchase).toMatchObject({
      status: "paid",
      provider_subscription_id: "sub_1",
      plan_applied_at: expect.any(String),
    });
  });

  it("se a app falhar entre marcar a compra como paga e mudar o plano, o aviso repetido muda o plano", async () => {
    const deps = settleDeps();
    const ref = { provider: "stripe", providerRef: "cs_123" };

    /* 1.º aviso: a compra fica «paid», mas a mudança de plano falha. */
    deps.setOrganizationPlan.mockRejectedValueOnce(new Error("base de dados em baixo"));
    await expect(confirmPlanPurchase(ref, { deps })).rejects.toThrow("base de dados em baixo");
    await expect(deps.getPurchase()).resolves.toMatchObject({ status: "paid", plan_applied_at: null });
    expect(deps.recordSystemAuditEvent).not.toHaveBeenCalled();

    /* 2.º aviso (o Stripe repete): acaba o trabalho em vez de o dar por feito. */
    const second = await confirmPlanPurchase(ref, { deps });
    expect(second).toMatchObject({ ok: true, resumed: true });
    expect(second.alreadySettled).toBeUndefined();
    expect(deps.setOrganizationPlan).toHaveBeenLastCalledWith(9, 3, expect.any(Object));
    await expect(deps.getPurchase()).resolves.toMatchObject({ plan_applied_at: expect.any(String) });
    expect(deps.recordSystemAuditEvent).toHaveBeenCalledTimes(1);

    /* 3.º aviso: agora sim, já está feito; o plano não volta a mudar. */
    const third = await confirmPlanPurchase(ref, { deps });
    expect(third).toMatchObject({ ok: true, alreadySettled: true });
    expect(deps.setOrganizationPlan).toHaveBeenCalledTimes(2);
    expect(deps.recordSystemAuditEvent).toHaveBeenCalledTimes(1);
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
