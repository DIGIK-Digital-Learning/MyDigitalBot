import { beforeEach, describe, expect, it, vi } from "vitest";

/* #332: criar, enviar, renovar e cancelar propostas; nada muda no cliente. */
const mocks = vi.hoisted(() => ({
  auth: { error: null, user: { id: "admin" }, orgId: 1 },
  insertOffer: vi.fn(),
  updateOfferIn: vi.fn(),
  listOffersOfOrg: vi.fn(),
  getPlanById: vi.fn(),
  setOrganizationLimits: vi.fn(),
  setOrganizationPlan: vi.fn(),
}));
vi.mock("@/lib/auth/platformAdmin", () => ({
  requirePlatformAdmin: async () => mocks.auth,
  platformAdminOrgIds: () => [1],
}));
vi.mock("@/lib/repos/plans/organizationOffers.repo", () => ({
  insertOffer: mocks.insertOffer,
  updateOfferIn: mocks.updateOfferIn,
  listOffersOfOrg: mocks.listOffersOfOrg,
}));
vi.mock("@/lib/repos/plans/plans.repo", () => ({
  getPlanById: mocks.getPlanById,
  listOrganizationsWithPlan: async () => [{ id: 10, name: "Zeta" }],
  setOrganizationLimits: mocks.setOrganizationLimits,
  setOrganizationPlan: mocks.setOrganizationPlan,
}));

import { offerView } from "@/lib/plans/offers";
import {
  cancelOffer,
  createOffer,
  editOffer,
  listOfferHistory,
  renewOffer,
  sendOffer,
} from "@/lib/services/plans/organizationOffers.service";

const NOW = new Date("2026-12-28T10:00:00Z");
const IN_30_DAYS = "2027-01-27T10:00:00.000Z";
const input = { name: " À medida ", planId: 2, amount: "450,50", limits: { users: 50 } };
const row = {
  id: 7,
  organization_id: 10,
  plan_id: 2,
  name: "À medida",
  limits: { users: 50 },
  amount_cents: 45050,
  status: "draft",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth = { error: null, user: { id: "admin" }, orgId: 1 };
  mocks.getPlanById.mockResolvedValue({ id: 2, name: "Starter", duration_days: null });
  mocks.insertOffer.mockResolvedValue(row);
  mocks.updateOfferIn.mockResolvedValue(row);
});

describe("propostas à medida", () => {
  it("cria um rascunho, sem mexer no plano nem nos limites do cliente", async () => {
    const { offer } = await createOffer({ orgId: 10, input, userId: "admin", now: NOW });
    expect(offer).toMatchObject({ id: 7, status: "draft", amountCents: 45050 });
    expect(mocks.insertOffer).toHaveBeenCalledWith(
      10,
      {
        name: "À medida",
        plan_id: 2,
        amount_cents: 45050,
        limits: {
          users: 50,
          teamMembers: null,
          assistants: null,
          automations: null,
          dailyMessagesPerChannel: null,
          collaboratorWeeklyMessages: null,
        },
      },
      { createdBy: "admin" },
    );
    expect(mocks.setOrganizationLimits).not.toHaveBeenCalled();
    expect(mocks.setOrganizationPlan).not.toHaveBeenCalled();
  });

  it.each([
    [{ name: "  " }, "INVALID_NAME"],
    [{ name: "x".repeat(81) }, "INVALID_NAME"],
    [{ amount: "0" }, "INVALID_AMOUNT"],
    [{ amount: "abc" }, "INVALID_AMOUNT"],
    [{ amount: "100000,01" }, "INVALID_AMOUNT"],
    [{ limits: { users: 0 } }, "INVALID_LIMITS"],
    [{ limits: { trackedLinks: 5 } }, "INVALID_LIMITS"],
    [{ limits: undefined }, "INVALID_LIMITS"],
    [{ planId: "2" }, "INVALID_PLAN"],
  ])("recusa %j", async (patch, error) => {
    expect(await createOffer({ orgId: 10, input: { ...input, ...patch } })).toEqual({ error });
    expect(mocks.insertOffer).not.toHaveBeenCalled();
  });

  it.each([
    { id: 1, name: "Demo", duration_days: 7 },
    { id: 9, name: "Interno", duration_days: null },
    null,
  ])("não parte da Demo, do Interno nem de um plano que não existe", async (plan) => {
    mocks.getPlanById.mockResolvedValue(plan);
    expect(await createOffer({ orgId: 10, input })).toEqual({ error: "INVALID_PLAN" });
  });

  it("organização que não existe, ou já com uma em aberto", async () => {
    expect(await createOffer({ orgId: 99, input })).toEqual({ error: "ORG_NOT_FOUND" });
    mocks.insertOffer.mockRejectedValue(Object.assign(new Error(), { code: "OFFER_OPEN" }));
    expect(await createOffer({ orgId: 10, input })).toEqual({ error: "OFFER_OPEN" });
  });

  it("só um rascunho se edita e se envia; enviada vale 30 dias", async () => {
    await editOffer({ offerId: 7, input, now: NOW });
    expect(mocks.updateOfferIn.mock.calls[0][1]).toEqual(["draft"]);
    await sendOffer({ offerId: 7, now: NOW });
    expect(mocks.updateOfferIn.mock.calls[1].slice(1, 3)).toEqual([
      ["draft"],
      { status: "sent", sent_at: NOW.toISOString(), expires_at: IN_30_DAYS },
    ]);
  });

  it("renovar conta 30 dias de hoje; cancelar não toca numa paga", async () => {
    await renewOffer({ offerId: 7, now: NOW });
    expect(mocks.updateOfferIn.mock.calls[0].slice(1, 3)).toEqual([
      ["sent"],
      { expires_at: IN_30_DAYS },
    ]);
    await cancelOffer({ offerId: 7, now: NOW });
    expect(mocks.updateOfferIn.mock.calls[1][1]).toEqual(["draft", "sent"]);
  });

  it("se a proposta já mudou, avisa em vez de gravar por cima", async () => {
    mocks.updateOfferIn.mockResolvedValue(null);
    expect(await sendOffer({ offerId: 7 })).toEqual({ error: "OFFER_CHANGED" });
  });

  it("uma enviada fora do prazo aparece como expirada", () => {
    const sent = { ...row, status: "sent", expires_at: IN_30_DAYS };
    expect(offerView(sent, NOW).status).toBe("sent");
    expect(offerView(sent, new Date(IN_30_DAYS)).status).toBe("expired");
  });
});

describe("histórico de propostas (#358)", () => {
  const history = [
    { ...row, id: 9, status: "sent", expires_at: IN_30_DAYS, created_at: "c", updated_at: "u" },
    { ...row, id: 8, status: "canceled", accepted_at: "a", created_at: "c", updated_at: "u" },
  ];
  const params = (id) => ({ params: Promise.resolve({ id }) });

  it("mantém a ordem e só dá data de cancelamento às canceladas", async () => {
    mocks.listOffersOfOrg.mockResolvedValue(history);
    const items = await listOfferHistory(10, { now: NOW });
    expect(items.map((item) => [item.id, item.status, item.canceledAt, item.acceptedAt])).toEqual([
      [9, "sent", null, null],
      [8, "canceled", "u", "a"],
    ]);
    const [late] = await listOfferHistory(10, { now: new Date(IN_30_DAYS) });
    expect(late.status).toBe("expired");
  });

  it("só a DIGIK o pode ler", async () => {
    mocks.auth = { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
    const { GET } = await import("@/app/api/admin/organizations/[id]/offers/route");
    expect((await GET(new Request("http://x"), params("10"))).status).toBe(403);
    expect(mocks.listOffersOfOrg).not.toHaveBeenCalled();
  });

  it("responde com as propostas da organização pedida, e 400 a um id inválido", async () => {
    mocks.listOffersOfOrg.mockResolvedValue(history);
    const { GET } = await import("@/app/api/admin/organizations/[id]/offers/route");
    const res = await GET(new Request("http://x"), params("10"));
    expect((await res.json()).items).toHaveLength(2);
    expect(mocks.listOffersOfOrg).toHaveBeenCalledWith(10);
    expect((await GET(new Request("http://x"), params("abc"))).status).toBe(400);
  });
});

describe("rotas das propostas", () => {
  const request = (body) => new Request("http://x", { method: "POST", body: JSON.stringify(body) });
  const params = (id) => ({ params: Promise.resolve({ id }) });

  it("quem não é da DIGIK não cria nem muda propostas", async () => {
    mocks.auth = { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
    const { POST } = await import("@/app/api/admin/organizations/[id]/offer/route");
    const { PATCH } = await import("@/app/api/admin/offers/[id]/route");
    expect((await POST(request(input), params("10"))).status).toBe(403);
    expect((await PATCH(request({ action: "send" }), params("7"))).status).toBe(403);
    expect(mocks.insertOffer).not.toHaveBeenCalled();
    expect(mocks.updateOfferIn).not.toHaveBeenCalled();
  });

  it("responde 201, 409 e 400 conforme o caso", async () => {
    const { POST } = await import("@/app/api/admin/organizations/[id]/offer/route");
    const { PATCH } = await import("@/app/api/admin/offers/[id]/route");
    expect((await POST(request(input), params("10"))).status).toBe(201);
    expect((await POST(request({ ...input, amount: "" }), params("10"))).status).toBe(400);
    expect((await PATCH(request({ action: "send" }), params("7"))).status).toBe(200);
    expect((await PATCH(request({ action: "constructor" }), params("7"))).status).toBe(400);
    mocks.updateOfferIn.mockResolvedValue(null);
    expect((await PATCH(request({ action: "cancel" }), params("7"))).status).toBe(409);
  });
});
