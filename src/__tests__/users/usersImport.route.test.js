import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * POST /api/users/import: o contrato da rota (o que o ecrã recebe), linha a
 * linha. Escrito antes de passar as regras para userImport.service.js e
 * corrido contra a rota antiga e a nova, com o mesmo resultado.
 */

const mocks = vi.hoisted(() => ({
  admin: { name: "admin-client" },
  requireOwnedOrg: vi.fn(),
  checkPlanActive: vi.fn(),
  getUsersInOrg: vi.fn(),
  getTagsByExactNamesInOrg: vi.fn(),
  addTagsToUser: vi.fn(),
  createUserWithAutomations: vi.fn(),
  recordAuditEvent: vi.fn(),
}));

vi.mock("@/lib/auth/guards", async (importOriginal) => ({
  handleApiError: (await importOriginal()).handleApiError,
  requireOwnedOrg: mocks.requireOwnedOrg,
  assertAssistantBelongsToOrg: async (_admin, _orgId, id) => id,
}));

vi.mock("@/lib/services/plans/planLimits", () => ({
  checkPlanActive: mocks.checkPlanActive,
}));

vi.mock("@/lib/repos/users/user.repo", () => ({
  getUsersInOrg: mocks.getUsersInOrg,
  addAssistantsToUser: vi.fn(),
  updateUserColumnsInOrg: vi.fn(),
}));

vi.mock("@/lib/repos/users/tag.repo.js", () => ({
  getTagsByExactNamesInOrg: mocks.getTagsByExactNamesInOrg,
  addTagsToUser: mocks.addTagsToUser,
}));

vi.mock("@/lib/services/automations/createUserWithAutomations", () => ({
  createUserWithAutomations: mocks.createUserWithAutomations,
}));

vi.mock("@/lib/services/audit/recordAuditEvent", () => ({
  recordAuditEvent: mocks.recordAuditEvent,
}));

import { POST } from "@/app/api/users/import/route";

function importRequest(users) {
  return new Request("http://localhost/api/users/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ organizationId: 9, users }),
  });
}

describe("POST /api/users/import", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.requireOwnedOrg.mockResolvedValue({ orgId: 9, admin: mocks.admin });
    mocks.checkPlanActive.mockResolvedValue({ body: null });
    mocks.getTagsByExactNamesInOrg.mockResolvedValue([{ id: 5, name: "VIP" }]);
    mocks.getUsersInOrg.mockResolvedValue({
      items: [
        { id: 1, name: "Antigo", email: "old@x.pt", phone_number: null },
        { id: 2, name: "Outro", email: null, phone_number: "+351911" },
      ],
    });
    mocks.createUserWithAutomations.mockImplementation(async ({ name }) => ({
      id: 101,
      name,
    }));
  });

  it("cria as linhas válidas, junta as tags e diz porque saltou as outras", async () => {
    const response = await POST(
      importRequest([
        { name: "Ana", email: "ana@x.pt", tags: "VIP" },
        { name: "Sem contacto" },
        { name: "Repetida", email: "ANA@x.pt" },
        { name: "Tag má", email: "b@x.pt", tags: "Inexistente" },
        { email: "c@x.pt" },
        { name: "Conflito", email: "old@x.pt", phoneNumber: "+351911" },
      ]),
    );

    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body).toMatchObject({
      totalReceived: 6,
      created: 1,
      updated: 0,
      skipped: 5,
      failed: 0,
      failedRows: [],
    });
    expect(body.skippedRows.map(({ row, code }) => [row, code])).toEqual([
      [2, "noIdentifier"],
      [3, "duplicateEmail"],
      [4, "unknownTags"],
      [5, "missingName"],
      [6, "conflict"],
    ]);

    expect(mocks.createUserWithAutomations).toHaveBeenCalledTimes(1);
    expect(mocks.createUserWithAutomations).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 9,
        name: "Ana",
        email: "ana@x.pt",
        assistantId: null,
        assistantIds: [],
      }),
    );
    expect(mocks.addTagsToUser).toHaveBeenCalledWith(mocks.admin, 101, [5]);
    expect(mocks.recordAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: 9 }),
      expect.objectContaining({
        details: { totalReceived: 6, created: 1, updated: 0, skipped: 5, failed: 0 },
      }),
    );
  });

  it("com a Demo terminada recusa com 403 e o corpo do plano, sem criar ninguém", async () => {
    mocks.checkPlanActive.mockResolvedValue({
      body: { error: "Plan expired", code: "PLAN_EXPIRED" },
    });

    const response = await POST(importRequest([{ name: "Ana", email: "ana@x.pt" }]));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Plan expired",
      code: "PLAN_EXPIRED",
    });
    expect(mocks.createUserWithAutomations).not.toHaveBeenCalled();
  });
});
