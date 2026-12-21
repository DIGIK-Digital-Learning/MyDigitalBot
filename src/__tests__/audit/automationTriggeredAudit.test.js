/**
 * O motor de automações regista "automation.triggered" no histórico
 * quando cria um run, e fica calado quando o run já existia.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getUserById: vi.fn(),
  getActiveAutomationRules: vi.fn(),
  createAutomationRunIfMissing: vi.fn(),
  recordSystemAuditEvent: vi.fn(),
}));

vi.mock("@/lib/repos/users/user.repo", () => ({
  getUserById: (...args) => mocks.getUserById(...args),
}));

vi.mock("@/lib/repos/automations/automationRules.repo", () => ({
  getActiveAutomationRules: (...args) =>
    mocks.getActiveAutomationRules(...args),
}));

vi.mock("@/lib/repos/automations/automationRuns.repo", () => ({
  createAutomationRunIfMissing: (...args) =>
    mocks.createAutomationRunIfMissing(...args),
}));

vi.mock("@/lib/services/audit/recordAuditEvent", () => ({
  recordSystemAuditEvent: (...args) => mocks.recordSystemAuditEvent(...args),
}));

import {
  emitAutomationEvent,
  queueAutomationRunForRule,
} from "@/lib/services/automations/automationEngine";

const rule = {
  id: "rule-1",
  organization_id: 4,
  name: "Boas-vindas",
  trigger_type: "user.created",
  channel: "whatsapp",
  delay_minutes: 10,
  payload: { message: "Olá" },
  whatsapp_template_id: null,
  assistant_id: null,
};

const user = {
  id: 42,
  name: "Ana Silva",
  organization_id: 4,
  assistant_id: null,
  phone_number: "+351912345678",
};

describe("registo de automações disparadas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.recordSystemAuditEvent.mockResolvedValue({});
  });

  it("regista o disparo quando o run é criado", async () => {
    mocks.createAutomationRunIfMissing.mockResolvedValue({ id: "run-1" });

    const run = await queueAutomationRunForRule({
      rule,
      user,
      baseTime: new Date("2026-09-10T10:00:00.000Z"),
    });

    expect(run).toEqual({ id: "run-1" });

    expect(mocks.recordSystemAuditEvent).toHaveBeenCalledTimes(1);
    expect(mocks.recordSystemAuditEvent).toHaveBeenCalledWith(4, {
      action: "automation.triggered",
      entityType: "automation_rule",
      entityId: "rule-1",
      entityLabel: "Boas-vindas",
      details: {
        triggerType: "user.created",
        channel: "whatsapp",
        userId: 42,
        userName: "Ana Silva",
        scheduledFor: "2026-09-10T10:10:00.000Z",
      },
    });
  });

  it("não regista quando o run já existia", async () => {
    mocks.createAutomationRunIfMissing.mockResolvedValue(null);

    const run = await queueAutomationRunForRule({ rule, user });

    expect(run).toBeNull();
    expect(mocks.recordSystemAuditEvent).not.toHaveBeenCalled();
  });

  it("não regista quando a regra não se aplica ao colaborador", async () => {
    const teamsRule = { ...rule, channel: "teams" };

    const run = await queueAutomationRunForRule({ rule: teamsRule, user });

    expect(run).toBeNull();
    expect(mocks.createAutomationRunIfMissing).not.toHaveBeenCalled();
    expect(mocks.recordSystemAuditEvent).not.toHaveBeenCalled();
  });
});

describe("utilizador criado por canal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.recordSystemAuditEvent.mockResolvedValue({});
    mocks.getUserById.mockResolvedValue({ ...user, teams_aad_object_id: "aad-1" });
    mocks.getActiveAutomationRules.mockResolvedValue([
      rule,
      { ...rule, id: "rule-teams", channel: "teams" },
    ]);
    mocks.createAutomationRunIfMissing.mockImplementation(async (row) => row);
  });

  it("só cria runs para os canais pedidos", async () => {
    const runs = await emitAutomationEvent({
      type: "user.created",
      organizationId: 4,
      userId: 42,
      channels: ["teams"],
    });

    expect(runs.map((run) => run.rule_id)).toEqual(["rule-teams"]);
  });
});
