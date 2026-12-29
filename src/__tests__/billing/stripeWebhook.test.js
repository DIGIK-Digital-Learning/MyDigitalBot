import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";

vi.mock("server-only", () => ({}));

/* Valores falsos, só para assinar os pedidos destes testes. */
const FAKE_SECRET = "segredo_falso_de_teste";
const stripe = new Stripe("chave_falsa_de_teste");

const stripeConfig = vi.hoisted(() => ({ client: null, secret: null }));
vi.mock("@/lib/billing/stripeClient", () => ({
  getStripeClient: () => stripeConfig.client,
  getStripeWebhookSecret: () => stripeConfig.secret,
}));

const service = vi.hoisted(() => ({ handleStripeEvent: vi.fn() }));
vi.mock("@/lib/services/billing/stripeWebhook.service", async (importOriginal) => ({
  ...(await importOriginal()),
  handleStripeEvent: service.handleStripeEvent,
}));

vi.mock("@/lib/services/billing/planPurchase.service", () => ({
  confirmPlanPurchase: vi.fn(),
  failPlanPurchase: vi.fn(),
}));

vi.mock("@/lib/services/billing/planSubscription.service", () => ({
  endPlanForSubscription: vi.fn(),
  endSupersededPurchases: vi.fn(),
  recordPlanPayment: vi.fn(),
}));

import { readStripeEvent } from "@/lib/billing/stripeEvent";
import { POST } from "@/app/api/billing/webhook/route";

const { cancelStripeSubscription, handleStripeEvent } = await vi.importActual(
  "@/lib/services/billing/stripeWebhook.service",
);

const METADATA = { purchase_id: "41", organization_id: "9", plan_id: "3" };

function sessionEvent(type, session = {}) {
  return {
    id: "evt_1",
    type,
    data: {
      object: {
        id: "cs_test_1",
        payment_status: "paid",
        subscription: "sub_1",
        metadata: METADATA,
        ...session,
      },
    },
  };
}

/* Fatura na forma da API recente do Stripe (parent.subscription_details). */
function invoiceEvent(type, invoice = {}) {
  return {
    id: "evt_2",
    type,
    created: 1804672830,
    data: {
      object: {
        id: "in_1",
        billing_reason: "subscription_cycle",
        currency: "eur",
        amount_paid: 29900,
        parent: { subscription_details: { subscription: "sub_1", metadata: METADATA } },
        lines: { data: [{ period: { start: 1804672800, end: 1807351200 } }] },
        status_transitions: { paid_at: 1804672820 },
        ...invoice,
      },
    },
  };
}

function subscriptionDeleted(subscription = {}) {
  return {
    id: "evt_3",
    type: "customer.subscription.deleted",
    data: {
      object: {
        id: "sub_1",
        status: "canceled",
        metadata: METADATA,
        cancellation_details: { reason: "payment_failed" },
        ...subscription,
      },
    },
  };
}

describe("leitura dos avisos do Stripe", () => {
  it("sessão concluída e paga: confirmar, com a subscrição", () => {
    expect(readStripeEvent(sessionEvent("checkout.session.completed"))).toEqual({
      kind: "paid",
      providerRef: "cs_test_1",
      subscriptionId: "sub_1",
    });
  });

  it("sessão concluída mas por pagar (confirmação posterior): esperar", () => {
    expect(
      readStripeEvent(sessionEvent("checkout.session.completed", { payment_status: "unpaid" })),
    ).toEqual({ kind: "awaiting_payment", providerRef: "cs_test_1" });
  });

  it("o pagamento posterior confirma ou falha a compra", () => {
    expect(
      readStripeEvent(
        sessionEvent("checkout.session.async_payment_succeeded", { payment_status: "paid" }),
      ),
    ).toEqual({ kind: "paid", providerRef: "cs_test_1", subscriptionId: "sub_1" });
    expect(
      readStripeEvent(
        sessionEvent("checkout.session.async_payment_failed", { payment_status: "unpaid" }),
      ),
    ).toMatchObject({ kind: "failed", providerRef: "cs_test_1" });
  });

  it("sessão expirada: falhar", () => {
    expect(
      readStripeEvent(sessionEvent("checkout.session.expired", { payment_status: "unpaid" })),
    ).toMatchObject({ kind: "failed", providerRef: "cs_test_1" });
  });

  it("fatura paga: o pagamento a registar, com o período e a data", () => {
    expect(readStripeEvent(invoiceEvent("invoice.paid"))).toEqual({
      kind: "payment_recorded",
      payment: {
        provider: "stripe",
        subscriptionId: "sub_1",
        purchaseId: 41,
        providerInvoiceId: "in_1",
        billingReason: "subscription_cycle",
        currency: "EUR",
        amountCents: 29900,
        periodStart: new Date(1804672800 * 1000),
        periodEnd: new Date(1807351200 * 1000),
        paidAt: new Date(1804672820 * 1000),
      },
    });
  });

  it("lê também a fatura na forma antiga da API (invoice.subscription)", () => {
    const read = readStripeEvent(
      invoiceEvent("invoice.paid", { parent: null, subscription: "sub_1", lines: null, period_start: 1804672800, period_end: 1807351200 }),
    );
    expect(read.payment).toMatchObject({
      subscriptionId: "sub_1",
      purchaseId: null,
      periodStart: new Date(1804672800 * 1000),
    });
  });

  it("cobrança falhada e subscrição terminada", () => {
    expect(readStripeEvent(invoiceEvent("invoice.payment_failed"))).toEqual({
      kind: "payment_failed",
      subscriptionId: "sub_1",
      purchaseId: 41,
    });
    expect(readStripeEvent(subscriptionDeleted())).toEqual({
      kind: "subscription_ended",
      subscriptionId: "sub_1",
      purchaseId: 41,
      reason: "Stripe: payment_failed",
    });
  });

  it("ignora o que não é da loja e eventos de outro tipo", () => {
    expect(readStripeEvent(sessionEvent("checkout.session.completed", { metadata: {} }))).toEqual({
      kind: "ignored",
    });
    expect(readStripeEvent(subscriptionDeleted({ metadata: {} }))).toEqual({ kind: "ignored" });
    expect(readStripeEvent(invoiceEvent("invoice.paid", { parent: null }))).toEqual({
      kind: "ignored",
    });
    expect(readStripeEvent({ type: "charge.succeeded", data: { object: {} } })).toEqual({
      kind: "ignored",
    });
    expect(readStripeEvent(null)).toEqual({ kind: "ignored" });
  });
});

describe("o que a loja faz com cada aviso", () => {
  const ref = { provider: "stripe", providerRef: "cs_test_1" };

  function deps(overrides = {}) {
    return {
      confirmPlanPurchase: vi.fn(async () => ({ ok: true, purchase: { id: 41, organization_id: 9 } })),
      failPlanPurchase: vi.fn(async () => ({ ok: true })),
      endPlanForSubscription: vi.fn(async () => ({ ok: true })),
      endSupersededPurchases: vi.fn(async () => ({ ok: true, ended: [] })),
      recordPlanPayment: vi.fn(async () => ({ ok: true })),
      cancelSubscription: vi.fn(),
      ...overrides,
    };
  }

  it("pago: confirma a compra pela sessão do Stripe e guarda a subscrição", async () => {
    const d = deps();
    await expect(
      handleStripeEvent(sessionEvent("checkout.session.completed"), { deps: d }),
    ).resolves.toMatchObject({ handled: true, kind: "paid" });
    expect(d.confirmPlanPurchase).toHaveBeenCalledWith(ref, { subscriptionId: "sub_1" });
    expect(d.failPlanPurchase).not.toHaveBeenCalled();
  });

  it("pago: termina as compras substituídas, cancelando a subscrição anterior", async () => {
    const d = deps();
    await handleStripeEvent(sessionEvent("checkout.session.completed"), { deps: d });
    expect(d.endSupersededPurchases).toHaveBeenCalledWith(9, {
      cancelSubscription: d.cancelSubscription,
    });
  });

  it("aviso repetido de uma compra já feita: volta a tentar o cancelamento que falhou", async () => {
    const d = deps({
      confirmPlanPurchase: vi.fn(async () => ({
        ok: true,
        alreadySettled: true,
        purchase: { id: 41, organization_id: 9 },
      })),
      endSupersededPurchases: vi
        .fn()
        .mockRejectedValueOnce(new Error("Stripe em baixo"))
        .mockResolvedValueOnce({ ok: true, ended: [30] }),
    });
    const event = sessionEvent("checkout.session.completed");

    await expect(handleStripeEvent(event, { deps: d })).rejects.toThrow("Stripe em baixo");
    await expect(handleStripeEvent(event, { deps: d })).resolves.toMatchObject({ handled: true });
    expect(d.endSupersededPurchases).toHaveBeenCalledTimes(2);
  });

  it("por pagar: não confirma nem falha", async () => {
    const d = deps();
    await expect(
      handleStripeEvent(sessionEvent("checkout.session.completed", { payment_status: "unpaid" }), {
        deps: d,
      }),
    ).resolves.toEqual({ handled: false, kind: "awaiting_payment" });
    expect(d.confirmPlanPurchase).not.toHaveBeenCalled();
    expect(d.failPlanPurchase).not.toHaveBeenCalled();
  });

  it("expirada ou falhada: falha a compra com o motivo", async () => {
    const d = deps();
    await handleStripeEvent(sessionEvent("checkout.session.expired"), { deps: d });
    expect(d.failPlanPurchase).toHaveBeenCalledWith(ref, {
      reason: expect.stringContaining("expirada"),
    });
    expect(d.confirmPlanPurchase).not.toHaveBeenCalled();
    expect(d.endSupersededPurchases).not.toHaveBeenCalled();
  });

  it("fatura paga: regista o pagamento (primeiro ou renovação)", async () => {
    const d = deps();
    await expect(
      handleStripeEvent(invoiceEvent("invoice.paid"), { deps: d }),
    ).resolves.toMatchObject({ handled: true, kind: "payment_recorded" });
    expect(d.recordPlanPayment).toHaveBeenCalledWith(
      expect.objectContaining({ providerInvoiceId: "in_1", subscriptionId: "sub_1", amountCents: 29900 }),
    );
  });

  it("cobrança falhada: o plano não muda (o Stripe volta a tentar)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const d = deps();
    await expect(
      handleStripeEvent(invoiceEvent("invoice.payment_failed"), { deps: d }),
    ).resolves.toEqual({ handled: false, kind: "payment_failed" });
    expect(d.endPlanForSubscription).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("subscrição terminada: termina o plano pela subscrição, não pela organização", async () => {
    const d = deps();
    await handleStripeEvent(subscriptionDeleted(), { deps: d });
    expect(d.endPlanForSubscription).toHaveBeenCalledWith(
      { provider: "stripe", subscriptionId: "sub_1", purchaseId: 41 },
      { reason: "Stripe: payment_failed" },
    );
  });

  it("compra que não existe: sem efeito e sem erro (o Stripe não precisa de repetir)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const d = deps({ confirmPlanPurchase: vi.fn(async () => ({ error: "PURCHASE_NOT_FOUND" })) });
    await expect(
      handleStripeEvent(sessionEvent("checkout.session.completed"), { deps: d }),
    ).resolves.toMatchObject({ handled: false, result: { error: "PURCHASE_NOT_FOUND" } });
    expect(d.endSupersededPurchases).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("erro inesperado: é lançado, para o Stripe repetir o aviso", async () => {
    const d = deps({
      confirmPlanPurchase: vi.fn(async () => {
        throw new Error("base de dados em baixo");
      }),
    });
    await expect(
      handleStripeEvent(sessionEvent("checkout.session.completed"), { deps: d }),
    ).rejects.toThrow("base de dados em baixo");
  });
});

describe("cancelar a subscrição anterior no Stripe", () => {
  const purchase = { id: 30, provider: "stripe", provider_subscription_id: "sub_old" };

  function fakeClient({ status = "active", retrieveError = null } = {}) {
    const retrieve = vi.fn(async () => {
      if (retrieveError) throw retrieveError;
      return { id: "sub_old", status };
    });
    const cancel = vi.fn(async () => ({ id: "sub_old", status: "canceled" }));
    return { client: { subscriptions: { retrieve, cancel } }, cancel };
  }

  it("cancela uma subscrição ativa, sem pedir acerto", async () => {
    const { client, cancel } = fakeClient();
    await cancelStripeSubscription(purchase, { getClient: () => client });
    expect(cancel).toHaveBeenCalledWith("sub_old");
  });

  it("já cancelada, ou que já não existe: conta como feita", async () => {
    const cancelada = fakeClient({ status: "canceled" });
    await cancelStripeSubscription(purchase, { getClient: () => cancelada.client });
    expect(cancelada.cancel).not.toHaveBeenCalled();

    const inexistente = fakeClient({ retrieveError: { code: "resource_missing" } });
    await cancelStripeSubscription(purchase, { getClient: () => inexistente.client });
    expect(inexistente.cancel).not.toHaveBeenCalled();
  });

  it("outro erro do Stripe é lançado, para se tentar outra vez", async () => {
    const { client } = fakeClient({ retrieveError: new Error("Stripe em baixo") });
    await expect(cancelStripeSubscription(purchase, { getClient: () => client })).rejects.toThrow(
      "Stripe em baixo",
    );
  });

  it("não toca em compras de outro fornecedor nem sem subscrição", async () => {
    const { client, cancel } = fakeClient();
    await cancelStripeSubscription({ id: 1, provider: "simulated" }, { getClient: () => client });
    await cancelStripeSubscription(
      { id: 2, provider: "stripe", provider_subscription_id: null },
      { getClient: () => client },
    );
    expect(cancel).not.toHaveBeenCalled();
  });
});

describe("POST /api/billing/webhook", () => {
  function signedRequest(event, { secret = FAKE_SECRET, signature } = {}) {
    const payload = JSON.stringify(event);
    const header =
      signature ?? stripe.webhooks.generateTestHeaderString({ payload, secret });
    return new Request("https://app.test/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": header, "content-type": "application/json" },
      body: payload,
    });
  }

  beforeEach(() => {
    stripeConfig.client = stripe;
    stripeConfig.secret = FAKE_SECRET;
    service.handleStripeEvent.mockReset();
    service.handleStripeEvent.mockResolvedValue({ handled: true, kind: "paid" });
  });

  it("assinatura válida: entrega o evento ao service e responde 200", async () => {
    const event = sessionEvent("checkout.session.completed");
    const response = await POST(signedRequest(event));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ received: true, handled: true });
    expect(service.handleStripeEvent).toHaveBeenCalledTimes(1);
    expect(service.handleStripeEvent.mock.calls[0][0]).toMatchObject({
      type: "checkout.session.completed",
      data: { object: { id: "cs_test_1" } },
    });
  });

  it("assinatura de outro segredo, ou corpo mexido: 400 e nada é tratado", async () => {
    const event = sessionEvent("checkout.session.completed");

    const outroSegredo = await POST(signedRequest(event, { secret: "outro_segredo" }));
    expect(outroSegredo.status).toBe(400);

    const payload = JSON.stringify(event);
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: FAKE_SECRET });
    const mexido = await POST(
      new Request("https://app.test/api/billing/webhook", {
        method: "POST",
        headers: { "stripe-signature": header },
        body: payload.replace("cs_test_1", "cs_test_2"),
      }),
    );
    expect(mexido.status).toBe(400);

    expect(service.handleStripeEvent).not.toHaveBeenCalled();
  });

  it("sem assinatura: 400", async () => {
    const response = await POST(
      new Request("https://app.test/api/billing/webhook", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(400);
    expect(service.handleStripeEvent).not.toHaveBeenCalled();
  });

  it("Stripe por configurar: 503", async () => {
    stripeConfig.secret = null;
    const response = await POST(signedRequest(sessionEvent("checkout.session.completed")));
    expect(response.status).toBe(503);
    expect(service.handleStripeEvent).not.toHaveBeenCalled();
  });

  it("erro ao tratar o evento: 500, para o Stripe repetir", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    service.handleStripeEvent.mockRejectedValue(new Error("base de dados em baixo"));
    const response = await POST(signedRequest(sessionEvent("checkout.session.completed")));
    expect(response.status).toBe(500);
    error.mockRestore();
  });
});
