import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* #333 (parte 1): o cliente recebe, vê e aceita a proposta; nada muda no plano. */
const mocks = vi.hoisted(() => ({
  auth: null,
  sendEmail: vi.fn(),
  latestOfferOfOrg: vi.fn(),
  acceptSentOffer: vi.fn(),
  updateOfferIn: vi.fn(),
  requireOwnedOrg: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/mailjet", () => ({
  DEFAULT_REPLY_TO: "geral@digik.pt",
  sendEmail: mocks.sendEmail,
}));
vi.mock("@/lib/repos/plans/organizationOffers.repo", () => ({
  acceptSentOffer: mocks.acceptSentOffer,
  latestOfferOfOrg: mocks.latestOfferOfOrg,
  updateOfferIn: mocks.updateOfferIn,
  getOfferOrganization: async (id) => ({
    id,
    name: "Zeta <b>",
    locale: "pt",
    owner_user_id: "dono",
  }),
}));
vi.mock("@/lib/repos/organizations/organizationMembers.repo", () => ({
  listMembers: async () => [
    { authUserId: "dono", typeKey: "admin" },
    { authUserId: "ana", typeKey: "admin" },
    { authUserId: "leitor", typeKey: "viewer" },
  ],
  getAuthUsersInfo: async (ids) =>
    Object.fromEntries(ids.map((id) => [id, { email: `${id}@zeta.test` }])),
}));
vi.mock("@/lib/repos/plans/plans.repo", () => ({
  getPlanById: async () => ({ id: 2, max_users: 100, max_assistants: 20 }),
}));
vi.mock("@/lib/auth/guards", async (original) => ({
  ...(await original()),
  requireOwnedOrg: mocks.requireOwnedOrg,
}));

import { offerView } from "@/lib/plans/offers";
import { acceptCustomerOffer, getCustomerOffer } from "@/lib/services/plans/customerOffer.service";
import { renewOffer, sendOffer } from "@/lib/services/plans/organizationOffers.service";

const NOW = new Date("2026-12-28T10:00:00Z");
const row = {
  id: 7,
  organization_id: 10,
  plan_id: 2,
  name: "À medida",
  limits: { users: 50 },
  amount_cents: 45000,
  status: "sent",
  expires_at: "2027-01-27T10:00:00Z",
  accepted_at: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", "true");
  vi.stubEnv("VERCEL_ENV", "production");
  mocks.sendEmail.mockResolvedValue({ sent: true });
  mocks.updateOfferIn.mockResolvedValue(row);
  mocks.latestOfferOfOrg.mockResolvedValue(row);
  mocks.acceptSentOffer.mockResolvedValue({ ...row, accepted_at: NOW.toISOString() });
  mocks.requireOwnedOrg.mockResolvedValue({ orgId: 10, user: { id: "ana", email: "ana@zeta.test" } });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("email da proposta ao cliente", () => {
  it("vai só para o dono e os Administradores, com os valores e o link", async () => {
    expect((await sendOffer({ offerId: 7, now: NOW })).email).toBe("sent");
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const mail = mocks.sendEmail.mock.calls[0][0];
    expect(mail.to.map((c) => c.email)).toEqual(["dono@zeta.test", "ana@zeta.test"]);
    expect(mail.text).toMatch(/450\s€\/mês com IVA \(365,85\s€ sem IVA\)/);
    expect(mail.text).toContain("Utilizadores: 50");
    expect(mail.text).toContain("Assistentes: 20");
    expect(mail.text).toContain("27 de janeiro de 2027");
    expect(mail.text).toContain("/pt/settings/plan");
    expect(mail.html).not.toContain("<b>");
  });

  it("renovar volta a mandar o email", async () => {
    expect((await renewOffer({ offerId: 7, now: NOW })).email).toBe("sent");
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["false", "production"],
    ["true", "preview"],
  ])("loja %s em %s: não escreve ao cliente", async (store, vercel) => {
    vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", store);
    vi.stubEnv("VERCEL_ENV", vercel);
    const result = await sendOffer({ offerId: 7, now: NOW });
    expect(result).toMatchObject({ email: "off", offer: { status: "sent" } });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("um email que falha não desfaz o envio, mas diz-se", async () => {
    mocks.sendEmail.mockRejectedValue(new Error("Mailjet"));
    const result = await sendOffer({ offerId: 7, now: NOW });
    expect(result).toMatchObject({ email: "failed", offer: { id: 7 } });
  });

  it("se a proposta já mudou, não manda nada", async () => {
    mocks.updateOfferIn.mockResolvedValue(null);
    expect(await sendOffer({ offerId: 7 })).toEqual({ error: "OFFER_CHANGED" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});

describe("a proposta vista pelo cliente", () => {
  it("mostra os limites finais: os da proposta e, vazios, os do plano", async () => {
    const offer = await getCustomerOffer(10, { now: NOW });
    expect(offer).toMatchObject({ id: 7, status: "sent", amountCents: 45000 });
    expect(offer.limits).toMatchObject({ users: 50, assistants: 20, automations: null });
  });

  it("nunca mostra um rascunho nem uma cancelada", async () => {
    for (const status of ["draft", "canceled"]) {
      mocks.latestOfferOfOrg.mockResolvedValue({ ...row, status });
      expect(await getCustomerOffer(10)).toBeNull();
    }
    mocks.latestOfferOfOrg.mockResolvedValue(null);
    expect(await getCustomerOffer(10)).toBeNull();
  });

  it("uma aceite continua aceite depois do prazo", () => {
    const accepted = { ...row, accepted_at: NOW.toISOString() };
    expect(offerView(accepted, new Date("2027-06-01")).status).toBe("accepted");
  });

  it("aceitar avisa a DIGIK, mesmo que o email falhe", async () => {
    const accept = () =>
      acceptCustomerOffer({ orgId: 10, offerId: 7, user: { id: "ana", email: "ana@zeta.test" }, now: NOW });
    expect(await accept()).toEqual({ ok: true });
    expect(mocks.sendEmail.mock.calls[0][0]).toMatchObject({ replyTo: "ana@zeta.test" });
    expect(mocks.sendEmail.mock.calls[0][0].text).toContain("Aceite por: ana@zeta.test");
    mocks.sendEmail.mockRejectedValue(new Error("Mailjet"));
    expect(await accept()).toEqual({ ok: true });
  });

  it("uma expirada, cancelada ou já aceite não se aceita", async () => {
    mocks.acceptSentOffer.mockResolvedValue(null);
    expect(await acceptCustomerOffer({ orgId: 10, offerId: 7, user: {} })).toEqual({
      error: "OFFER_NOT_AVAILABLE",
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});

describe("rota /api/billing/offer", () => {
  const post = (body) =>
    new Request("http://x/api/billing/offer", { method: "POST", body: JSON.stringify(body) });

  it("só Administradores da organização", async () => {
    mocks.requireOwnedOrg.mockResolvedValue({
      error: Response.json({ error: "Forbidden" }, { status: 403 }),
    });
    const { POST } = await import("@/app/api/billing/offer/route");
    expect((await POST(post({ orgId: 10, offerId: 7 }))).status).toBe(403);
    expect(mocks.requireOwnedOrg).toHaveBeenCalledWith(10, { permission: "__admin_only__" });
    expect(mocks.acceptSentOffer).not.toHaveBeenCalled();
  });

  it("responde 200, 400, 409 e, com a loja desligada, 404", async () => {
    const { POST } = await import("@/app/api/billing/offer/route");
    expect((await POST(post({ orgId: 10, offerId: 7 }))).status).toBe(200);
    expect((await POST(post({ orgId: 10 }))).status).toBe(400);
    mocks.acceptSentOffer.mockResolvedValue(null);
    expect((await POST(post({ orgId: 10, offerId: 7 }))).status).toBe(409);
    vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", "false");
    expect((await POST(post({ orgId: 10, offerId: 7 }))).status).toBe(404);
  });
});
