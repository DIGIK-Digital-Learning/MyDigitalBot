import { beforeEach, describe, expect, it, vi } from "vitest";
/* Organização com WhatsApp e Teams ligados (#301): o bloqueio não entra aqui. */
vi.mock("@/lib/services/broadcast/whatsappChannel", () => ({
  channelBlock: vi.fn(async () => null),
  whatsappChannelBlock: vi.fn(async () => null),
}));

vi.mock("@/lib/repos/broadcast/scheduledBroadcasts.repo", () => ({
  createScheduledBroadcast: vi.fn(async (row) => ({
    id: "schedule-1",
    ...row,
  })),
  countManualQueuedBroadcasts: vi.fn(async () => 0),
}));
/* Limite diário de envios (#188): tem testes próprios; aqui há sempre espaço. */
vi.mock("@/lib/repos/plans/adminDailySends.repo", () => ({
  claimAdminDailySend: vi.fn(async () => ({ ok: true, used: 1, limit: 10 })),
  setAdminDailySendSource: vi.fn(async () => {}),
  releaseAdminDailySend: vi.fn(async () => {}),
  refundScheduledSend: vi.fn(async () => {}),
  countAdminDailySends: vi.fn(async () => ({ whatsapp: 0, teams: 0 })),
}));
/* O limite de agendadas tem testes próprios (automationScheduledLimits); aqui, sem limite. */
vi.mock("@/lib/services/plans/planLimits", async (importOriginal) => ({
  ...(await importOriginal()),
  getOrgLimits: vi.fn(async () => ({
    plan: { id: 4, name: "Enterprise", level: 4 },
    limits: { scheduledMessages: null },
  })),
}));
vi.mock("@/lib/auth/guards", async (importOriginal) => ({
  /*
   * O handleApiError verdadeiro: é ele que transforma as recusas lançadas
   * pelos services (throwHttpResponse) no corpo que o ecrã recebe.
   */
  handleApiError: (await importOriginal()).handleApiError,
  requireOwnedOrg: vi.fn(async () => ({
    orgId: 1,
    user: { id: "admin" },
    admin: {},
  })),
  requireAllRecipientsToBeKnownUsers: vi.fn(() => [5700]),
  assertUsersBelongToOrg: vi.fn(),
}));
import { createScheduledBroadcast } from "@/lib/repos/broadcast/scheduledBroadcasts.repo";
import { POST } from "@/app/api/broadcast/schedule/route";

describe("agendar pergunta aberta", () => {
  beforeEach(() => vi.clearAllMocks());
  const request = (question) => ({
    json: async () => ({
      orgId: 1,
      channel: "whatsapp",
      scheduledFor: "2099-01-01T12:00:00Z",
      payload: { recipients: [{ userId: 5700 }], question },
    }),
  });
  it("guarda a pergunta normalizada e a avaliação para o envio agendado", async () => {
    const response = await POST(
      request({
        kind: "open",
        body: " Pergunta ",
        expectedAnswer: " Esperada ",
      }),
    );
    expect(response.status).toBe(200);
    expect(createScheduledBroadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          question: {
            kind: "open",
            body: "Pergunta",
            expectedAnswer: "Esperada",
            aiEvaluation: true,
          },
        }),
      }),
    );
  });
  it("rejeita o agendamento sem resposta esperada", async () => {
    const response = await POST(request({ kind: "open", body: "Pergunta" }));
    expect(response.status).toBe(400);
    expect(createScheduledBroadcast).not.toHaveBeenCalled();
  });
});
