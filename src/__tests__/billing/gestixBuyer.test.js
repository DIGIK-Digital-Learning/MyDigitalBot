import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/admin", () => ({ getSupabaseAdminClient: vi.fn() }));

const service = vi.hoisted(() => ({ getGestixBuyer: vi.fn() }));
vi.mock("@/lib/services/billing/gestixBuyer.service", async (importOriginal) => ({
  ...(await importOriginal()),
  getGestixBuyer: service.getGestixBuyer,
}));

import { gestixBuyerView, normalizeBuyerEmail } from "@/lib/billing/gestixBuyer";
import { GET } from "@/app/api/billing/gestix/buyer/route";

const { getGestixBuyer, isGestixTokenValid } = await vi.importActual(
  "@/lib/services/billing/gestixBuyer.service",
);

/* Token falso, só destes testes; na Vercel fica só o hash. */
const FAKE_TOKEN = "token_falso_de_teste_gestix";
const FAKE_HASH = crypto.createHash("sha256").update(FAKE_TOKEN).digest("hex");

const PT_BILLING = {
  company_name: "Empresa Exemplo, Lda.",
  vat_number: "123456789",
  address: "Rua das Flores, 10",
  postal_code: "1000-001",
  city: "Lisboa",
  region: null,
  country: "PT",
  vies_name: null,
};

describe("resposta para a Gestix", () => {
  it("empresa em Portugal: mesmo contrato da Academy, com o regime de IVA", () => {
    expect(gestixBuyerView(PT_BILLING, "pt_vat")).toEqual({
      encontrado: true,
      nif: "123456789",
      nif_valido_pt: true,
      nome: "Empresa Exemplo, Lda.",
      morada: "Rua das Flores, 10",
      codigo_postal: "1000-001",
      localidade: "Lisboa",
      pais: "PT",
      regime_iva: "pt_vat",
      iva_taxa: 23,
      nome_vies: null,
    });
  });

  it("empresa noutro país da UE: NIF com o prefixo, autoliquidação e nome do VIES", () => {
    const spain = {
      ...PT_BILLING,
      vat_number: "ESB12345678",
      postal_code: "28001",
      city: "Madrid",
      country: "ES",
      vies_name: "EMPRESA SL",
    };
    expect(gestixBuyerView(spain, "eu_reverse_charge")).toMatchObject({
      nif: "ESB12345678",
      nif_valido_pt: false,
      pais: "ES",
      regime_iva: "eu_reverse_charge",
      iva_taxa: 0,
      nome_vies: "EMPRESA SL",
    });
  });

  it("fora da UE sem número fiscal nem código postal: campos a null", () => {
    expect(
      gestixBuyerView(
        { ...PT_BILLING, vat_number: null, postal_code: null, country: "AE", city: "Dubai" },
        "outside_eu",
      ),
    ).toMatchObject({ nif: null, nif_valido_pt: false, codigo_postal: null, pais: "AE", iva_taxa: 0 });
  });

  it("sem faturação: não encontrado", () => {
    expect(gestixBuyerView(null, "pt_vat")).toEqual({ encontrado: false });
  });

  it("email: minúsculas, sem espaços, e recusa o que não é email", () => {
    expect(normalizeBuyerEmail("  Ana+Teste@Empresa.PT ")).toBe("ana+teste@empresa.pt");
    expect(normalizeBuyerEmail("sem-arroba")).toBeNull();
    expect(normalizeBuyerEmail("")).toBeNull();
    expect(normalizeBuyerEmail(null)).toBeNull();
  });
});

describe("procurar o comprador", () => {
  const purchase = {
    id: 52,
    organization_id: 9,
    tax_treatment: "pt_vat",
    billing: { ...PT_BILLING, company_name: "Nome antigo, Lda." },
  };

  it("usa a faturação atual da organização da compra paga mais recente", async () => {
    const deps = {
      findLatestPaidPurchaseByEmail: vi.fn(async () => purchase),
      getBillingProfile: vi.fn(async () => PT_BILLING),
    };
    await expect(getGestixBuyer("dono@empresa.pt", { deps })).resolves.toMatchObject({
      encontrado: true,
      nome: "Empresa Exemplo, Lda.",
    });
    expect(deps.getBillingProfile).toHaveBeenCalledWith(9);
  });

  it("se a organização já não tiver faturação, vale a cópia da compra", async () => {
    const deps = {
      findLatestPaidPurchaseByEmail: vi.fn(async () => purchase),
      getBillingProfile: vi.fn(async () => null),
    };
    await expect(getGestixBuyer("dono@empresa.pt", { deps })).resolves.toMatchObject({
      nome: "Nome antigo, Lda.",
    });
  });

  it("email sem compras pagas: não encontrado", async () => {
    const deps = {
      findLatestPaidPurchaseByEmail: vi.fn(async () => null),
      getBillingProfile: vi.fn(),
    };
    await expect(getGestixBuyer("x@y.pt", { deps })).resolves.toEqual({ encontrado: false });
    expect(deps.getBillingProfile).not.toHaveBeenCalled();
  });
});

describe("token da Gestix", () => {
  const env = { GESTIX_TOKEN_HASH: FAKE_HASH };

  it("aceita o token certo e recusa o resto", () => {
    expect(isGestixTokenValid(`Bearer ${FAKE_TOKEN}`, env)).toBe(true);
    expect(isGestixTokenValid(`bearer ${FAKE_TOKEN}`, env)).toBe(true);
    expect(isGestixTokenValid("Bearer outro_token", env)).toBe(false);
    expect(isGestixTokenValid(FAKE_TOKEN, env)).toBe(false);
    expect(isGestixTokenValid(null, env)).toBe(false);
  });

  it("sem hash configurado (ou com um hash mal escrito), recusa tudo", () => {
    expect(isGestixTokenValid(`Bearer ${FAKE_TOKEN}`, {})).toBe(false);
    expect(isGestixTokenValid(`Bearer ${FAKE_TOKEN}`, { GESTIX_TOKEN_HASH: "abc" })).toBe(false);
  });
});

describe("GET /api/billing/gestix/buyer", () => {
  const request = (email, token = FAKE_TOKEN) =>
    new Request(
      `https://app.test/api/billing/gestix/buyer?email=${encodeURIComponent(email)}`,
      { headers: token ? { authorization: `Bearer ${token}` } : {} },
    );

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", "true");
    vi.stubEnv("GESTIX_TOKEN_HASH", FAKE_HASH);
    service.getGestixBuyer.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("200 com os dados; o email chega normalizado (um + vai como %2B)", async () => {
    service.getGestixBuyer.mockResolvedValue(gestixBuyerView(PT_BILLING, "pt_vat"));
    const response = await GET(request("Ana+Teste@Empresa.pt"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({ encontrado: true, nif: "123456789" });
    expect(service.getGestixBuyer).toHaveBeenCalledWith("ana+teste@empresa.pt");
  });

  it("404 quando não há comprador", async () => {
    service.getGestixBuyer.mockResolvedValue({ encontrado: false });
    const response = await GET(request("x@y.pt"));
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ encontrado: false });
  });

  it("401 sem token ou com token errado, sem procurar nada", async () => {
    expect((await GET(request("x@y.pt", null))).status).toBe(401);
    expect((await GET(request("x@y.pt", "errado"))).status).toBe(401);
    expect(service.getGestixBuyer).not.toHaveBeenCalled();
  });

  it("400 com email inválido", async () => {
    const response = await GET(request("nao-e-email"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ erro: "email_invalido" });
  });

  it("500 num erro nosso (a Gestix faz Retry)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    service.getGestixBuyer.mockRejectedValue(new Error("base de dados em baixo"));
    const response = await GET(request("x@y.pt"));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ erro: "erro_interno" });
    error.mockRestore();
  });

  it("loja desligada: 404", async () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", "false");
    expect((await GET(request("x@y.pt"))).status).toBe(404);
    expect(service.getGestixBuyer).not.toHaveBeenCalled();
  });
});
