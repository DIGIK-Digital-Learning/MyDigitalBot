// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * «Mensagem por ler» e «Mensagem lida» não disparam: não se criam nem se
 * ativam regras com esses gatilhos, mas as antigas podem ser pausadas.
 */
const mocks = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }));

vi.mock("@/lib/auth/guards", () => ({
  assertAssistantBelongsToOrg: vi.fn(async (_admin, _org, id) => id),
}));
vi.mock("@/lib/repos/automations/automationRules.repo", () => ({
  assertNoActiveInactivityRuleConflict: vi.fn(),
  countAutomationRulesByOrg: vi.fn(async () => 0),
  createAutomationRule: mocks.create,
  deleteAutomationRule: vi.fn(),
  getOrgAutomationRules: vi.fn(),
  updateAutomationRule: mocks.update,
}));
vi.mock("@/lib/services/audit/recordAuditEvent", () => ({ recordAuditEvent: vi.fn() }));
vi.mock("@/lib/services/broadcast/whatsappChannel", () => ({ channelBlock: vi.fn(async () => null) }));
vi.mock("@/lib/services/plans/planLimits", () => ({
  checkPlanActive: vi.fn(async () => ({ body: null })),
  getOrgLimits: vi.fn(async () => ({ limits: { automations: 20 } })),
  hasRoomFor: () => true,
  limitReachedBody: vi.fn(),
  planExpiredBody: () => null,
}));
vi.mock("@/lib/services/automations/automationEngine", () => ({
  sanitizeAutomationPayload: (payload) => payload,
}));

import {
  createAutomationRuleForOrg,
  updateAutomationRuleForOrg,
} from "@/lib/services/automations/automationRules.service";

const refused = { status: 409, responseBody: { code: "TRIGGER_NOT_AVAILABLE" } };
const rule = (fields) => ({
  orgId: 1,
  ruleId: 5,
  rule: { id: 5, name: "R", channel: "teams", trigger_type: "message.unread", is_active: false, ...fields },
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.create.mockResolvedValue({ id: 5 });
  mocks.update.mockResolvedValue({ id: 5 });
});

describe("gatilhos que não disparam", () => {
  it.each(["message.unread", "message.read"])("não cria uma regra %s", async (triggerType) => {
    await expect(
      createAutomationRuleForOrg({ orgId: 1 }, { name: "R", triggerType, channel: "teams", isActive: false }),
    ).rejects.toMatchObject(refused);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("cria as outras", async () => {
    await createAutomationRuleForOrg(
      { orgId: 1 },
      { name: "R", triggerType: "user.created", channel: "teams", isActive: true },
    );
    expect(mocks.create).toHaveBeenCalled();
  });

  it("não ativa uma regra antiga nem passa uma ativa para esse gatilho", async () => {
    await expect(updateAutomationRuleForOrg(rule(), { is_active: true })).rejects.toMatchObject(refused);
    await expect(
      updateAutomationRuleForOrg(rule({ trigger_type: "user.created", is_active: true }), {
        trigger_type: "message.unread",
      }),
    ).rejects.toMatchObject(refused);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("deixa pausar uma que já estava ativa", async () => {
    await updateAutomationRuleForOrg(rule({ is_active: true }), { is_active: false });
    expect(mocks.update).toHaveBeenCalledWith(5, { is_active: false });
  });
});
