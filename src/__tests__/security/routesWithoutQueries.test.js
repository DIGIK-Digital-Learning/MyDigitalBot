// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * O que quatro rotas pedem à base de dados e respondem. Escrito com as queries
 * ainda dentro das rotas; o mesmo teste tem de passar com elas nos repos.
 */
const mocks = vi.hoisted(() => ({
  calls: [],
  results: [],
  requireOwnedOrg: vi.fn(),
  requireOrgForUser: vi.fn(),
  assertUsersBelongToOrg: vi.fn(),
  assertTagsBelongToOrg: vi.fn(),
  recordAuditEvent: vi.fn(),
  createResponse: vi.fn(),
}));

/* Cliente falso: grava cada query (cliente, tabela, passos) pela ordem. */
function fakeClient(name) {
  return {
    from(table) {
      const steps = [];
      mocks.calls.push([name, table, steps]);
      const query = new Proxy(
        {},
        {
          get(_, method) {
            if (method === "then") {
              const result = mocks.results.shift() ?? { data: null, error: null };
              return (resolve) => resolve(result);
            }
            return (...args) => {
              steps.push([
                method,
                ...args.map((arg) => (typeof arg === "string" ? arg.replace(/\s+/g, "") : arg)),
              ]);
              return query;
            };
          },
        },
      );
      return query;
    },
  };
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/admin", () => ({
  getSupabaseAdminClient: () => fakeClient("service-role-do-modulo"),
}));
vi.mock("@/lib/auth/guards", async (importOriginal) => ({
  ...(await importOriginal()),
  requireOwnedOrg: mocks.requireOwnedOrg,
  requireOrgForUser: mocks.requireOrgForUser,
  assertUsersBelongToOrg: mocks.assertUsersBelongToOrg,
  assertTagsBelongToOrg: mocks.assertTagsBelongToOrg,
}));
vi.mock("@/lib/services/audit/recordAuditEvent", () => ({
  recordAuditEvent: mocks.recordAuditEvent,
  recordSystemAuditEvent: vi.fn(),
}));
vi.mock("@/lib/openai/client", () => ({
  openai: { responses: { create: mocks.createResponse } },
}));

import { GET as getRuns } from "@/app/api/automations/runs/route";
import { GET as getMaterialized } from "@/app/api/automations/materialized/route";
import { POST as bulkTags } from "@/app/api/users/bulk-tags/route";
import { POST as suggest } from "@/app/api/broadcast/suggest/route";
import { PERMISSIONS } from "@/lib/auth/permissions";

const auth = () => ({
  orgId: 7,
  user: { id: "user-1" },
  supabase: fakeClient("sessao"),
  admin: fakeClient("admin-do-guard"),
});
const denied = () => ({
  error: Response.json({ error: "Forbidden" }, { status: 403 }),
});
const post = (body) =>
  new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) });
const answer = async (response) => [response.status, await response.json()];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.calls.length = 0;
  mocks.results.length = 0;
  mocks.requireOwnedOrg.mockImplementation(async () => auth());
  mocks.requireOrgForUser.mockImplementation(async () => auth());
  mocks.assertUsersBelongToOrg.mockImplementation(async (_, __, ids) => ids);
  mocks.assertTagsBelongToOrg.mockImplementation(async (_, __, ids) => ids);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe.each([
  [
    "runs",
    getRuns,
    [
      ["select", "*,user_row:user_id(id,name)"],
      ["eq", "organization_id", 7],
      ["order", "created_at", { ascending: false }],
    ],
  ],
  [
    "materialized",
    getMaterialized,
    [
      [
        "select",
        "*,user_row:user!automation_run_user_id_fkey(id,name,email),scheduled_broadcast:scheduled_broadcast!automation_run_scheduled_broadcast_id_fkey(id,status,channel,scheduled_for,payload,recipient_count,created_at)",
      ],
      ["eq", "organization_id", 7],
      ["not", "scheduled_broadcast_id", "is", null],
      ["order", "scheduled_for", { ascending: false }],
    ],
  ],
])("GET /api/automations/%s", (name, GET, steps) => {
  const get = (query) => GET(new Request(`http://localhost/api/automations/${name}${query}`));

  it("lê com a sessão da pessoa, só a organização dela", async () => {
    mocks.results.push({ data: [{ id: 1 }], error: null });

    expect(await answer(await get("?orgId=7"))).toEqual([200, { items: [{ id: 1 }] }]);
    expect(mocks.requireOwnedOrg).toHaveBeenCalledWith(7, {
      permission: PERMISSIONS.AUTOMATIONS_VIEW,
    });
    expect(mocks.calls).toEqual([["sessao", "automation_run", [...steps, ["limit", 100]]]]);
  });

  it.each([
    ["9999", 500],
    ["-3", 1],
    ["20", 20],
  ])("limit=%s pede %i linhas", async (limit, expected) => {
    await get(`?orgId=7&limit=${limit}`);
    expect(mocks.calls[0][2].at(-1)).toEqual(["limit", expected]);
  });

  it("sem linhas devolve uma lista vazia", async () => {
    expect(await answer(await get("?orgId=7"))).toEqual([200, { items: [] }]);
  });

  it("sem acesso não faz a query", async () => {
    mocks.requireOwnedOrg.mockImplementation(async () => denied());
    expect((await get("?orgId=7")).status).toBe(403);
    expect(mocks.calls).toEqual([]);
  });

  it("um erro da base de dados dá 500", async () => {
    mocks.results.push({ data: null, error: new Error("falhou") });
    expect(await answer(await get("?orgId=7"))).toEqual([
      500,
      { error: "Failed to load automation runs" },
    ]);
  });
});

describe("POST /api/users/bulk-tags", () => {
  const rows = [
    { user_id: 1, tag_id: 5 },
    { user_id: 1, tag_id: 6 },
    { user_id: 2, tag_id: 5 },
    { user_id: 2, tag_id: 6 },
  ];
  const upsert = [
    "admin-do-guard",
    "user_tag",
    [["upsert", rows, { onConflict: "user_id,tag_id", ignoreDuplicates: true }]],
  ];
  const clear = ["admin-do-guard", "user_tag", [["delete"], ["in", "user_id", [1, 2]]]];

  it.each([
    ["add", [upsert]],
    [
      "remove",
      [
        [
          "admin-do-guard",
          "user_tag",
          [["delete"], ["in", "user_id", [1, 2]], ["in", "tag_id", [5, 6]]],
        ],
      ],
    ],
    ["set", [clear, upsert]],
  ])("%s: queries e registo no histórico", async (op, calls) => {
    const response = await bulkTags(post({ ids: [1, "2"], tagIds: ["5", 6], op }));

    expect(await answer(response)).toEqual([200, { ok: true }]);
    expect(mocks.calls).toEqual(calls);
    expect(mocks.requireOrgForUser).toHaveBeenCalledWith(1, {
      permission: PERMISSIONS.USERS_EDIT,
    });
    expect(mocks.assertUsersBelongToOrg).toHaveBeenCalledWith(expect.anything(), 7, [1, 2]);
    expect(mocks.assertTagsBelongToOrg).toHaveBeenCalledWith(expect.anything(), 7, [5, 6]);
    expect(mocks.recordAuditEvent).toHaveBeenCalledTimes(1);
    expect(mocks.recordAuditEvent).toHaveBeenCalledWith(expect.objectContaining({ orgId: 7 }), {
      action: "user.tags_updated",
      details: { op, userCount: 2, userIds: [1, 2], tagIds: [5, 6] },
    });
  });

  it("sem op, junta", async () => {
    await bulkTags(post({ ids: [1, 2], tagIds: [5, 6] }));
    expect(mocks.calls).toEqual([upsert]);
  });

  it("set sem tags só limpa", async () => {
    const response = await bulkTags(post({ ids: [1, 2], tagIds: [], op: "set" }));
    expect(await answer(response)).toEqual([200, { ok: true }]);
    expect(mocks.calls).toEqual([clear]);
    expect(mocks.recordAuditEvent).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ ids: [], tagIds: [5] }, "ids required"],
    [{ ids: [1], tagIds: [] }, "tagIds required"],
    [{ ids: [1], tagIds: [5], op: "outra" }, "invalid op"],
  ])("recusa %j", async (body, error) => {
    expect(await answer(await bulkTags(post(body)))).toEqual([400, { error }]);
    expect(mocks.calls).toEqual([]);
    expect(mocks.recordAuditEvent).not.toHaveBeenCalled();
  });

  it("sem acesso não escreve", async () => {
    mocks.requireOrgForUser.mockImplementation(async () => denied());
    expect((await bulkTags(post({ ids: [1], tagIds: [5] }))).status).toBe(403);
    expect(mocks.calls).toEqual([]);
  });

  it.each(["assertUsersBelongToOrg", "assertTagsBelongToOrg"])(
    "%s falha: não escreve",
    async (guard) => {
      mocks[guard].mockRejectedValue(new Error("de outra organização"));
      expect((await bulkTags(post({ ids: [1], tagIds: [5] }))).status).toBe(500);
      expect(mocks.calls).toEqual([]);
    },
  );

  it.each([
    ["add", 0],
    ["remove", 0],
    ["set", 0],
    ["set", 1],
  ])("%s com erro na query %i dá 500 e não fica no histórico", async (op, failing) => {
    for (let i = 0; i < failing; i += 1) mocks.results.push({ data: null, error: null });
    mocks.results.push({ data: null, error: new Error("falhou") });

    expect(await answer(await bulkTags(post({ ids: [1], tagIds: [5], op })))).toEqual([
      500,
      { error: "Failed to update user tags" },
    ]);
    expect(mocks.calls).toHaveLength(failing + 1);
    expect(mocks.recordAuditEvent).not.toHaveBeenCalled();
  });
});

describe("POST /api/broadcast/suggest", () => {
  const nameQuery = [
    "admin-do-guard",
    "organization",
    [["select", "name"], ["eq", "id", 7], ["maybeSingle"]],
  ];
  const body = { orgId: 7, prompt: "Fala da Acme" };

  beforeEach(() => {
    mocks.createResponse.mockResolvedValue({
      status: "completed",
      output_text: JSON.stringify({ text: "Bem-vindo à Acme" }),
    });
  });

  it("usa o nome da organização e devolve a proposta", async () => {
    mocks.results.push({ data: { name: "Acme" }, error: null });

    /* O nome por extenso passa a {{empresa}}: prova que chegou ao service. */
    expect(await answer(await suggest(post(body)))).toEqual([
      200,
      { text: "Bem-vindo à {{empresa}}" },
    ]);
    expect(mocks.calls).toEqual([nameQuery]);
    expect(mocks.requireOwnedOrg).toHaveBeenCalledWith(7, {
      permission: [PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS],
    });
    expect(JSON.parse(mocks.createResponse.mock.calls[0][0].input)).toEqual({
      pedido: "Fala da Acme",
      texto_atual: "",
    });
  });

  it("se o nome não se conseguir ler, propõe na mesma", async () => {
    mocks.results.push({ data: null, error: new Error("falhou") });
    expect(await answer(await suggest(post(body)))).toEqual([
      200,
      { text: "Bem-vindo à Acme" },
    ]);
  });

  it("a OpenAI a falhar dá 502", async () => {
    mocks.createResponse.mockRejectedValue(new Error("sem resposta"));
    expect(await answer(await suggest(post(body)))).toEqual([
      502,
      { error: "Suggestion failed" },
    ]);
  });

  it.each([
    [{ orgId: 7 }, "Missing prompt"],
    [{ orgId: 7, prompt: "a".repeat(601) }, "Prompt too long"],
    [{ orgId: 7, currentText: "a".repeat(4097) }, "Prompt too long"],
  ])("recusa antes de ler a base de dados", async (input, error) => {
    expect(await answer(await suggest(post(input)))).toEqual([400, { error }]);
    expect(mocks.calls).toEqual([]);
  });

  it("sem acesso não lê nem pede à OpenAI", async () => {
    mocks.requireOwnedOrg.mockImplementation(async () => denied());
    expect((await suggest(post(body))).status).toBe(403);
    expect(mocks.calls).toEqual([]);
    expect(mocks.createResponse).not.toHaveBeenCalled();
  });
});
