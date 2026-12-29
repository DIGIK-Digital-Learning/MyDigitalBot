import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/admin", () => ({ getSupabaseAdminClient: vi.fn() }));
vi.mock("@/lib/services/audit/recordAuditEvent", () => ({
  recordSystemAuditEvent: vi.fn(),
}));

import {
  endPlanForSubscription,
  endSupersededPurchases,
  recordPlanPayment,
} from "@/lib/services/billing/planSubscription.service";

/*
 * Uma organização (9) que trocou do Starter (compra 41, sub_old) para o
 * Growth (compra 52, sub_new). As duas mudaram o plano; a 52 é a em vigor.
 */
function store() {
  const purchases = [
    {
      id: 41,
      organization_id: 9,
      plan_id: 3,
      status: "paid",
      provider: "stripe",
      provider_subscription_id: "sub_old",
      amount_cents: 29900,
      currency: "EUR",
      plan_applied_at: "2027-01-05T10:00:00.000Z",
      ended_at: null,
    },
    {
      id: 52,
      organization_id: 9,
      plan_id: 4,
      status: "paid",
      provider: "stripe",
      provider_subscription_id: "sub_new",
      amount_cents: 89900,
      currency: "EUR",
      plan_applied_at: "2027-02-10T10:00:00.000Z",
      ended_at: null,
    },
  ];
  const payments = [];

  const deps = {
    getPurchase: vi.fn(async (id) => purchases.find((p) => p.id === Number(id)) ?? null),
    findPurchaseBySubscription: vi.fn(
      async (provider, subscriptionId) =>
        purchases.find(
          (p) => p.provider === provider && p.provider_subscription_id === subscriptionId,
        ) ?? null,
    ),
    listOpenPurchases: vi.fn(async (orgId) =>
      purchases
        .filter((p) => p.organization_id === orgId && p.plan_applied_at && !p.ended_at)
        .sort((a, b) => b.plan_applied_at.localeCompare(a.plan_applied_at)),
    ),
    markPurchaseEnded: vi.fn(async (id, { now = new Date() } = {}) => {
      const purchase = purchases.find((p) => p.id === id);
      if (!purchase || purchase.ended_at) return null;
      purchase.ended_at = now.toISOString();
      return purchase;
    }),
    insertPlanPayment: vi.fn(async (row) => {
      if (payments.some((p) => p.providerInvoiceId === row.providerInvoiceId)) return null;
      payments.push(row);
      return { id: payments.length, ...row };
    }),
    endPurchasedPlan: vi.fn(async () => ({ ok: true })),
  };

  return { purchases, payments, deps };
}

describe("trocar de plano", () => {
  it("cancela a subscrição anterior e termina essa compra; a nova fica em vigor", async () => {
    const { purchases, deps } = store();
    const cancelSubscription = vi.fn();

    await expect(endSupersededPurchases(9, { cancelSubscription, deps })).resolves.toEqual({
      ok: true,
      ended: [41],
    });

    expect(cancelSubscription).toHaveBeenCalledTimes(1);
    expect(cancelSubscription).toHaveBeenCalledWith(expect.objectContaining({ id: 41 }));
    expect(purchases[0].ended_at).toEqual(expect.any(String));
    expect(purchases[1].ended_at).toBeNull();
  });

  it("uma só compra em vigor: não cancela nada", async () => {
    const { purchases, deps } = store();
    purchases[0].ended_at = "2027-02-10T10:00:05.000Z";
    const cancelSubscription = vi.fn();

    await expect(endSupersededPurchases(9, { cancelSubscription, deps })).resolves.toEqual({
      ok: true,
      ended: [],
    });
    expect(cancelSubscription).not.toHaveBeenCalled();
  });

  it("se o cancelamento falhar, a compra fica por terminar e a tentativa seguinte acaba", async () => {
    const { purchases, deps } = store();
    const cancelSubscription = vi
      .fn()
      .mockRejectedValueOnce(new Error("Stripe em baixo"))
      .mockResolvedValueOnce(undefined);

    await expect(endSupersededPurchases(9, { cancelSubscription, deps })).rejects.toThrow(
      "Stripe em baixo",
    );
    expect(purchases[0].ended_at).toBeNull();

    await expect(endSupersededPurchases(9, { cancelSubscription, deps })).resolves.toEqual({
      ok: true,
      ended: [41],
    });
  });

  it("uma compra sem subscrição (pagamento simulado) termina sem chamar o fornecedor", async () => {
    const { purchases, deps } = store();
    purchases[0].provider = "simulated";
    purchases[0].provider_subscription_id = null;
    const cancelSubscription = vi.fn();

    await endSupersededPurchases(9, { cancelSubscription, deps });
    expect(cancelSubscription).not.toHaveBeenCalled();
    expect(purchases[0].ended_at).toEqual(expect.any(String));
  });
});

describe("a subscrição acabou", () => {
  it("a subscrição antiga, cancelada numa troca, não desliga o plano novo", async () => {
    const { purchases, deps } = store();

    await expect(
      endPlanForSubscription({ provider: "stripe", subscriptionId: "sub_old" }, { deps }),
    ).resolves.toEqual({ ok: true, superseded: true });

    expect(deps.endPurchasedPlan).not.toHaveBeenCalled();
    expect(purchases[0].ended_at).toEqual(expect.any(String));
    expect(purchases[1].ended_at).toBeNull();
  });

  it("a subscrição em vigor tira o plano à organização, uma só vez", async () => {
    const { purchases, deps } = store();
    const ref = { provider: "stripe", subscriptionId: "sub_new" };

    await expect(endPlanForSubscription(ref, { reason: "cancelada", deps })).resolves.toEqual({
      ok: true,
    });
    expect(deps.endPurchasedPlan).toHaveBeenCalledWith(9, expect.objectContaining({ reason: "cancelada" }));
    expect(purchases[1].ended_at).toEqual(expect.any(String));

    /* O Stripe repete o aviso: o plano não volta a ser terminado. */
    await endPlanForSubscription(ref, { deps });
    expect(deps.endPurchasedPlan).toHaveBeenCalledTimes(1);
  });

  it("se terminar o plano falhar, a compra continua em vigor para a tentativa seguinte", async () => {
    const { purchases, deps } = store();
    deps.endPurchasedPlan.mockResolvedValueOnce({ error: "DEMO_PLAN_NOT_FOUND" });

    await expect(
      endPlanForSubscription({ provider: "stripe", subscriptionId: "sub_new" }, { deps }),
    ).resolves.toEqual({ error: "DEMO_PLAN_NOT_FOUND" });
    expect(purchases[1].ended_at).toBeNull();
  });

  it("subscrição ainda sem compra gravada: encontra-a pelo id da compra dos metadata", async () => {
    const { purchases, deps } = store();
    purchases[1].provider_subscription_id = null;

    await expect(
      endPlanForSubscription(
        { provider: "stripe", subscriptionId: "sub_new", purchaseId: 52 },
        { deps },
      ),
    ).resolves.toEqual({ ok: true });
    expect(deps.endPurchasedPlan).toHaveBeenCalledTimes(1);
  });

  it("subscrição desconhecida", async () => {
    const { deps } = store();
    await expect(
      endPlanForSubscription({ provider: "stripe", subscriptionId: "sub_x" }, { deps }),
    ).resolves.toEqual({ error: "PURCHASE_NOT_FOUND" });
    expect(deps.endPurchasedPlan).not.toHaveBeenCalled();
  });
});

describe("renovações", () => {
  const renewal = {
    provider: "stripe",
    subscriptionId: "sub_new",
    providerInvoiceId: "in_2",
    billingReason: "subscription_cycle",
    currency: "eur",
    amountCents: 89900,
    periodStart: new Date("2027-03-10T10:00:00Z"),
    periodEnd: new Date("2027-04-10T10:00:00Z"),
    paidAt: new Date("2027-03-10T10:00:30Z"),
  };

  it("cada fatura paga fica registada na compra da subscrição", async () => {
    const { payments, deps } = store();

    await expect(recordPlanPayment(renewal, { deps })).resolves.toMatchObject({
      ok: true,
      payment: { purchaseId: 52, orgId: 9, providerInvoiceId: "in_2", amountCents: 89900 },
    });
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      currency: "EUR",
      billingReason: "subscription_cycle",
      periodStart: renewal.periodStart,
      periodEnd: renewal.periodEnd,
    });
  });

  it("o aviso repetido não regista a mesma fatura duas vezes", async () => {
    const { payments, deps } = store();
    await recordPlanPayment(renewal, { deps });
    await expect(recordPlanPayment(renewal, { deps })).resolves.toMatchObject({
      ok: true,
      alreadyRecorded: true,
    });
    expect(payments).toHaveLength(1);
  });

  it("a primeira fatura pode chegar antes de a subscrição estar gravada na compra", async () => {
    const { purchases, payments, deps } = store();
    purchases[1].provider_subscription_id = null;

    await recordPlanPayment(
      { ...renewal, providerInvoiceId: "in_1", billingReason: "subscription_create", purchaseId: 52 },
      { deps },
    );
    expect(payments[0]).toMatchObject({ purchaseId: 52, providerInvoiceId: "in_1" });
  });

  it("avisa quando o valor pago é diferente do da compra, mas regista o que foi pago", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { payments, deps } = store();

    await recordPlanPayment({ ...renewal, amountCents: 99900 }, { deps });
    expect(warn).toHaveBeenCalled();
    expect(payments[0].amountCents).toBe(99900);
    warn.mockRestore();
  });

  it("fatura de uma subscrição que não é da loja, ou sem id: não regista nada", async () => {
    const { payments, deps } = store();
    await expect(
      recordPlanPayment({ ...renewal, subscriptionId: "sub_x" }, { deps }),
    ).resolves.toEqual({ error: "PURCHASE_NOT_FOUND" });
    await expect(
      recordPlanPayment({ ...renewal, providerInvoiceId: null }, { deps }),
    ).resolves.toEqual({ error: "INVOICE_REF_MISSING" });
    expect(payments).toHaveLength(0);
  });
});
