// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/* #361: as rotas dos serviços e custos, com a base de dados simulada. */
const mocks = vi.hoisted(() => ({
  requirePlatformAdmin: vi.fn(),
  repo: {
    listPlatformServices: vi.fn(),
    insertPlatformService: vi.fn(),
    updatePlatformService: vi.fn(),
    deletePlatformService: vi.fn(),
    listServiceCosts: vi.fn(),
    setServiceCost: vi.fn(),
    listServiceCostChanges: vi.fn(),
  },
}));

vi.mock("@/lib/auth/platformAdmin", () => ({
  requirePlatformAdmin: mocks.requirePlatformAdmin,
}));
vi.mock("@/lib/repos/platform/platformServices.repo", () => mocks.repo);
vi.mock("@/lib/repos/organizations/organizationMembers.repo", () => ({
  getAuthUsersInfo: vi.fn(async (ids) =>
    Object.fromEntries(ids.map((id) => [id, { email: `${id}@digik.test` }])),
  ),
}));

import * as costs from "@/app/api/admin/services/costs/route";
import * as list from "@/app/api/admin/services/route";
import * as one from "@/app/api/admin/services/[id]/route";
import * as cost from "@/app/api/admin/services/[id]/costs/[month]/route";
import * as history from "@/app/api/admin/services/[id]/costs/[month]/history/route";
import { addMonths, currentMonth, isFreeMonth, isMonth, monthCount } from "@/lib/platform/serviceCosts";

const URL_BASE = "http://localhost/api/admin/services";
const request = (body, query = "") =>
  new Request(`${URL_BASE}${query}`, body ? { method: "POST", body: JSON.stringify(body) } : {});
const context = (params) => ({ params: Promise.resolve(params) });
const answer = async (response) => ({ status: response.status, body: await response.json() });

const service = {
  id: 1, name: "Supabase", purpose: null, plan_name: null, is_active: true,
  owner_name: null, panel_url: null, notes: null, updated_at: "2026-12-30T10:00:00Z",
};
const NOTHING_WRITTEN = () => {
  for (const name of ["insertPlatformService", "updatePlatformService", "deletePlatformService", "setServiceCost"]) {
    expect(mocks.repo[name]).not.toHaveBeenCalled();
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePlatformAdmin.mockResolvedValue({ user: { id: "ana" }, orgId: 1 });
  mocks.repo.insertPlatformService.mockImplementation(async (row) => ({ ...service, ...row }));
  mocks.repo.updatePlatformService.mockImplementation(async (id, patch) => ({ ...service, id, ...patch }));
  mocks.repo.setServiceCost.mockImplementation(async (value) => ({
    service_id: value.serviceId, month: value.month, amount_cents: value.amountCents, source: value.source,
    original_amount_cents: value.originalAmountCents, original_currency: value.originalCurrency,
    note: value.note, updated_at: "2026-12-30T10:00:00Z", updated_by: value.userId,
  }));
});

describe("acesso", () => {
  const calls = {
    "ver serviços": () => list.GET(),
    "criar serviço": () => list.POST(request({ name: "X" })),
    "mudar serviço": () => one.PATCH(request({ name: "X" }), context({ id: "1" })),
    "apagar serviço": () => one.DELETE(request(), context({ id: "1" })),
    "ver custos": () => costs.GET(request(null, "/costs?from=2026-01&to=2026-12")),
    "gravar custo": () => cost.PUT(request({ amount: "1", source: "invoice" }), context({ id: "1", month: "2026-11" })),
    "retirar custo": () => cost.DELETE(request(), context({ id: "1", month: "2026-11" })),
    "ver alterações": () => history.GET(request(), context({ id: "1", month: "2026-11" })),
  };

  it.each(Object.keys(calls))("sem acesso à Administração, recusa: %s", async (name) => {
    mocks.requirePlatformAdmin.mockResolvedValue({
      error: Response.json({ error: "Forbidden" }, { status: 403 }),
    });
    expect((await calls[name]()).status).toBe(403);
    for (const fn of Object.values(mocks.repo)) expect(fn).not.toHaveBeenCalled();
  });
});

describe("serviços", () => {
  it("cria com os textos limpos e quem criou", async () => {
    const { status, body } = await answer(
      await list.POST(request({ name: " Sentry ", planName: "  ", panelUrl: "https://sentry.io", isActive: false })),
    );
    expect(status).toBe(201);
    expect(mocks.repo.insertPlatformService).toHaveBeenCalledWith({
      name: "Sentry", plan_name: null, panel_url: "https://sentry.io/", is_active: false, updated_by: "ana",
    });
    expect(body.item).toMatchObject({ name: "Sentry", planName: null, isActive: false });
  });

  it("só muda os campos enviados", async () => {
    await one.PATCH(request({ isActive: false }), context({ id: "1" }));
    expect(mocks.repo.updatePlatformService).toHaveBeenCalledWith(1, { is_active: false, updated_by: "ana" });
  });

  it("guarda, corrige e tira o período gratuito (#362)", async () => {
    const patch = (body) => one.PATCH(request(body), context({ id: "1" })).then(answer);
    const { body } = await patch({ freeFrom: "2026-01", paidFrom: "2026-11" });
    expect(mocks.repo.updatePlatformService).toHaveBeenLastCalledWith(1, {
      free_from: "2026-01-01", paid_from: "2026-11-01", updated_by: "ana",
    });
    expect(body.item).toMatchObject({ freeFrom: "2026-01", paidFrom: "2026-11" });

    await patch({ freeFrom: null, paidFrom: null });
    expect(mocks.repo.updatePlatformService).toHaveBeenLastCalledWith(1, {
      free_from: null, paid_from: null, updated_by: "ana",
    });
  });

  it.each([
    [{}, "NAME_REQUIRED"],
    [{ name: "X", freeFrom: "2026-13" }, "INVALID_MONTH"],
    [{ name: "X", freeFrom: "2099-01" }, "MONTH_IN_FUTURE"],
    [{ name: "X", paidFrom: "2026-11" }, "INVALID_FREE_PERIOD"],
    [{ name: "X", freeFrom: "2026-11", paidFrom: "2026-11" }, "INVALID_FREE_PERIOD"],
    [{ name: "x".repeat(81) }, "FIELD_TOO_LONG"],
    [{ name: 5 }, "INVALID_FIELD"],
    [{ name: "X", panelUrl: "javascript:alert(1)" }, "INVALID_URL"],
    [{ name: "X", panelUrl: "http://x.pt" }, "INVALID_URL"],
    [{ name: "X", isActive: "não" }, "INVALID_FIELD"],
  ])("recusa %o", async (input, code) => {
    const { status, body } = await answer(await list.POST(request(input)));
    expect([status, body.code]).toEqual([400, code]);
    NOTHING_WRITTEN();
  });

  it("explica o nome repetido, o serviço com custos e o que não existe", async () => {
    mocks.repo.insertPlatformService.mockRejectedValue({ code: "23505" });
    expect(await answer(await list.POST(request({ name: "Supabase" })))).toMatchObject({
      status: 409, body: { code: "SERVICE_NAME_TAKEN" },
    });

    mocks.repo.deletePlatformService.mockRejectedValueOnce({ code: "23503" });
    expect(await answer(await one.DELETE(request(), context({ id: "1" })))).toMatchObject({
      status: 409, body: { code: "SERVICE_HAS_COSTS" },
    });

    mocks.repo.deletePlatformService.mockResolvedValueOnce(null);
    expect((await one.DELETE(request(), context({ id: "99" }))).status).toBe(404);
    expect((await one.DELETE(request(), context({ id: "abc" }))).status).toBe(400);
  });
});

describe("custos", () => {
  const put = (body, month = "2026-11") =>
    cost.PUT(request(body), context({ id: "1", month })).then(answer);

  it("grava em cêntimos, com a fatura original e quem gravou", async () => {
    const { status, body } = await put({
      amount: "23,45", source: "invoice", originalAmount: "25", originalCurrency: "usd", note: " Pro ",
    });
    expect(status).toBe(200);
    expect(mocks.repo.setServiceCost).toHaveBeenCalledWith({
      serviceId: 1, month: "2026-11-01", amountCents: 2345, source: "invoice",
      originalAmountCents: 2500, originalCurrency: "USD", note: "Pro", userId: "ana",
    });
    expect(body.item).toMatchObject({ month: "2026-11", amountCents: 2345, updatedBy: "ana@digik.test" });
  });

  it("aceita 0 €", async () => {
    expect((await put({ amount: "0", source: "invoice" })).body.item.amountCents).toBe(0);
  });

  it.each([
    [{ source: "invoice" }, "2026-11", "INVALID_AMOUNT"],
    [{ amount: "-1", source: "invoice" }, "2026-11", "INVALID_AMOUNT"],
    [{ amount: "1000001", source: "invoice" }, "2026-11", "INVALID_AMOUNT"],
    [{ amount: "1", source: "api" }, "2026-11", "INVALID_SOURCE"],
    [{ amount: "1", source: "invoice", originalAmount: "5" }, "2026-11", "INVALID_ORIGINAL_AMOUNT"],
    [{ amount: "1", source: "invoice", originalCurrency: "USD" }, "2026-11", "INVALID_ORIGINAL_AMOUNT"],
    [{ amount: "1", source: "invoice" }, "2026-13", "INVALID_MONTH"],
    [{ amount: "1", source: "invoice" }, "2099-01", "MONTH_IN_FUTURE"],
  ])("recusa %o em %s", async (body, month, code) => {
    const result = await put(body, month);
    expect([result.status, result.body.code]).toEqual([400, code]);
    NOTHING_WRITTEN();
  });

  it("retira o valor sem o trocar por 0 €", async () => {
    mocks.repo.setServiceCost.mockResolvedValue(null);
    expect((await cost.DELETE(request(), context({ id: "1", month: "2026-11" }))).status).toBe(200);
    expect(mocks.repo.setServiceCost).toHaveBeenCalledWith({ serviceId: 1, month: "2026-11-01", userId: "ana" });
  });

  it("responde 404 se o serviço não existir", async () => {
    mocks.repo.setServiceCost.mockRejectedValue({ message: "SERVICE_NOT_FOUND" });
    expect((await put({ amount: "1", source: "invoice" })).status).toBe(404);
  });

  it("lê um intervalo de meses e recusa os que não fazem sentido", async () => {
    mocks.repo.listServiceCosts.mockResolvedValue([
      { service_id: 1, month: "2026-11-01", amount_cents: 2345, source: "estimate", updated_by: "ana" },
    ]);
    const get = (query) => costs.GET(request(null, `/costs${query}`)).then(answer);
    const { body } = await get("?from=2026-01&to=2026-12");
    expect(mocks.repo.listServiceCosts).toHaveBeenCalledWith({ from: "2026-01-01", to: "2026-12-01" });
    expect(body.items[0]).toMatchObject({ month: "2026-11", source: "estimate", updatedBy: "ana@digik.test" });

    for (const query of ["", "?from=2026-12&to=2026-01", "?from=2020-01&to=2026-12"]) {
      expect((await get(query)).status).toBe(400);
    }
  });

  it("mostra o valor antes e depois de cada alteração", async () => {
    mocks.repo.listServiceCostChanges.mockResolvedValue([
      { id: 2, old_value: { amount_cents: 2500, source: "estimate" }, new_value: null, changed_at: "x", changed_by: "ana" },
    ]);
    const { body } = await answer(await history.GET(request(), context({ id: "1", month: "2026-11" })));
    expect(body.items[0]).toMatchObject({
      before: { amountCents: 2500, source: "estimate" }, after: null, changedBy: "ana@digik.test",
    });
  });
});

it("contas com meses", () => {
  expect([isMonth("2026-12"), isMonth("2026-1"), isMonth("2026-12-01"), isMonth(null)]).toEqual([true, false, false, false]);
  expect([addMonths("2026-01", -1), addMonths("2026-12", 1), addMonths("2026-12", -11)]).toEqual(["2025-12", "2027-01", "2026-01"]);
  expect(monthCount("2026-01", "2026-12")).toBe(12);
  const free = { freeFrom: "2026-10", paidFrom: "2026-12" };
  expect(["2026-09", "2026-10", "2026-11", "2026-12"].map((month) => isFreeMonth(free, month))).toEqual([false, true, true, false]);
  expect(isFreeMonth({ freeFrom: "2026-10", paidFrom: null }, "2027-05")).toBe(true);
  expect(isFreeMonth({ freeFrom: null, paidFrom: null }, "2026-12")).toBe(false);
  /* À meia-noite em Lisboa, no verão, ainda é o dia anterior em UTC. */
  expect(currentMonth(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07");
});
