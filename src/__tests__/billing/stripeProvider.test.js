import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getPaymentProvider } from "@/lib/billing/paymentProviders";
import { createStripeProvider, stripeProvider } from "@/lib/billing/stripeProvider";
import { chargeFor } from "@/lib/billing/vat";

function fakeStripe() {
  const create = vi.fn(async () => ({ id: "cs_test_1", url: "https://checkout.stripe.test/cs_test_1" }));
  return { client: { checkout: { sessions: { create } } }, create };
}

const PURCHASE = { id: 41, organization_id: 9, plan_id: 3 };

function checkoutInput(overrides = {}) {
  const charge = chargeFor(29900, "pt_vat");
  return {
    purchase: PURCHASE,
    plan: { id: 3, name: "Starter" },
    billing: { company_name: "Empresa Exemplo, Lda.", vat_number: "123456789", country: "PT" },
    taxTreatment: "pt_vat",
    currency: "EUR",
    ...charge,
    customerEmail: "dono@empresa.test",
    locale: "pt",
    successUrl: "https://app.test/settings/plan?purchase=41&result=success",
    cancelUrl: "https://app.test/settings/plan?purchase=41&result=canceled",
    ...overrides,
  };
}

describe("fornecedor stripe", () => {
  it("abre uma subscrição mensal pelo valor que a loja deu, com price_data", async () => {
    const { client, create } = fakeStripe();
    const provider = createStripeProvider({ getClient: () => client });

    const result = await provider.createCheckout(checkoutInput());

    expect(result).toEqual({
      providerRef: "cs_test_1",
      redirectUrl: "https://checkout.stripe.test/cs_test_1",
    });
    const [params, options] = create.mock.calls[0];
    expect(params.mode).toBe("subscription");
    expect(params.line_items).toEqual([
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: 29900,
          recurring: { interval: "month" },
          product_data: { name: "MyDigitalBot Starter" },
        },
      },
    ]);
    expect(params).toMatchObject({
      client_reference_id: "41",
      customer_email: "dono@empresa.test",
      locale: "pt",
      success_url: "https://app.test/settings/plan?purchase=41&result=success",
      cancel_url: "https://app.test/settings/plan?purchase=41&result=canceled",
    });
    expect(options).toEqual({ idempotencyKey: "plan_purchase_41" });
  });

  it("leva o id da compra e da organização na sessão e na subscrição", async () => {
    const { client, create } = fakeStripe();
    const provider = createStripeProvider({ getClient: () => client });

    await provider.createCheckout(checkoutInput());

    const metadata = { purchase_id: "41", organization_id: "9", plan_id: "3" };
    const [params] = create.mock.calls[0];
    expect(params.metadata).toEqual(metadata);
    expect(params.subscription_data).toEqual({ metadata });
  });

  it("fora de Portugal cobra o valor sem IVA, sem o recalcular", async () => {
    const { client, create } = fakeStripe();
    const provider = createStripeProvider({ getClient: () => client });

    await provider.createCheckout(
      checkoutInput({ ...chargeFor(29900, "outside_eu"), taxTreatment: "outside_eu", locale: "en" }),
    );

    const [params] = create.mock.calls[0];
    expect(params.line_items[0].price_data.unit_amount).toBe(24309);
    expect(params.locale).toBe("en");
  });

  it("não pede outra vez o NIF nem a morada, nem cria Prices ou taxas no Stripe", async () => {
    const { client, create } = fakeStripe();
    const provider = createStripeProvider({ getClient: () => client });

    await provider.createCheckout(checkoutInput());

    const [params] = create.mock.calls[0];
    expect(params).not.toHaveProperty("tax_id_collection");
    expect(params).not.toHaveProperty("billing_address_collection");
    expect(params).not.toHaveProperty("automatic_tax");
    expect(params.line_items[0]).not.toHaveProperty("price");
  });

  it("serve um plano à medida: qualquer nome e qualquer valor", async () => {
    const { client, create } = fakeStripe();
    const provider = createStripeProvider({ getClient: () => client });

    await provider.createCheckout(
      checkoutInput({ plan: { id: 77, name: "Custom Empresa X" }, amountCents: 123456 }),
    );

    const [params] = create.mock.calls[0];
    expect(params.line_items[0].price_data).toMatchObject({
      unit_amount: 123456,
      product_data: { name: "MyDigitalBot Custom Empresa X" },
    });
  });

  it("recusa um valor inválido e a falta da chave, sem chamar o Stripe", async () => {
    const { client, create } = fakeStripe();
    const provider = createStripeProvider({ getClient: () => client });
    await expect(provider.createCheckout(checkoutInput({ amountCents: 0 }))).rejects.toThrow();
    await expect(provider.createCheckout(checkoutInput({ amountCents: 299.5 }))).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();

    const semChave = createStripeProvider({ getClient: () => null });
    await expect(semChave.createCheckout(checkoutInput())).rejects.toThrow("STRIPE_SECRET_KEY");
  });
});

describe("PAYMENT_PROVIDER=stripe", () => {
  it("usa o Stripe quando há chave, e recusa quando falta", () => {
    expect(
      getPaymentProvider({ PAYMENT_PROVIDER: "stripe", STRIPE_SECRET_KEY: "chave_falsa_de_teste" }).provider,
    ).toBe(stripeProvider);
    expect(getPaymentProvider({ PAYMENT_PROVIDER: "stripe" })).toEqual({
      error: "PAYMENT_PROVIDER_NOT_CONFIGURED",
    });
  });
});
