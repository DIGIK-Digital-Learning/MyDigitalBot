/**
 * Perguntas: service e routes, com o repo simulado.
 *
 * As routes de questions/* deixaram de falar com o repo e passaram a usar
 * questions.service.js. Estes testes fixam o que o cliente recebe (status
 * e texto do erro), para provar que a mudança de camada não mudou a API.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  getQuestionsByOrg: vi.fn(),
  getQuestionInOrg: vi.fn(),
  getQuestionMessages: vi.fn(),
  getQuestionAnswers: vi.fn(),
  getUsersMap: vi.fn(),
  getUsersWithTags: vi.fn(),
  getAssistantNamesByOrg: vi.fn(),
  updateQuestionAnswerAdminVerdict: vi.fn(),
}));
const requireOwnedOrg = vi.hoisted(() => vi.fn());

vi.mock("@/lib/repos/questions/questions.repo", () => repo);
// O repo está simulado, por isso a leitura não precisa de sessão Supabase.
vi.mock("@/lib/db/readAccess", async () => {
  const actual = await vi.importActual("@/lib/db/readAccess");
  return { ...actual, withSessionReadAccess: (_auth, read) => read() };
});
vi.mock("@/lib/auth/guards", async () => {
  const actual = await vi.importActual("@/lib/auth/guards");
  return { ...actual, requireOwnedOrg: (...args) => requireOwnedOrg(...args) };
});

import { PATCH as patchAnswer } from "@/app/api/questions/answers/[id]/route";
import { GET as getDetail } from "@/app/api/questions/report-detail/route";
import {
  correctAnswerVerdict,
  getQuestionExportByOrg,
  getQuestionReportsByOrg,
} from "@/lib/services/questions/questions.service";

const QUIZ = {
  id: 1,
  organization_id: 7,
  kind: "quiz",
  body: "Qual é a cor do céu?",
  options: ["Azul", "Verde"],
  created_at: "2026-12-01T10:00:00Z",
};

function patchRequest(body) {
  return { json: () => Promise.resolve(body) };
}

beforeEach(() => {
  vi.clearAllMocks();
  requireOwnedOrg.mockResolvedValue({ orgId: 7, user: { id: "u" }, supabase: {} });
  repo.getQuestionMessages.mockResolvedValue([]);
  repo.getQuestionAnswers.mockResolvedValue([]);
  repo.getUsersMap.mockResolvedValue(new Map());
  repo.getUsersWithTags.mockResolvedValue([]);
  repo.getAssistantNamesByOrg.mockResolvedValue([]);
});

describe("questions.service", () => {
  it("junta perguntas, envios e respostas na lista de relatórios", async () => {
    repo.getQuestionsByOrg.mockResolvedValue([QUIZ]);
    repo.getQuestionMessages.mockResolvedValue([{ question_id: 1, user_id: 10 }]);
    repo.getQuestionAnswers.mockResolvedValue([
      { question_id: 1, user_id: 10, is_correct: true, option_index: 0 },
    ]);

    const reports = await getQuestionReportsByOrg(7);

    expect(repo.getQuestionsByOrg).toHaveBeenCalledWith(7);
    expect(repo.getQuestionMessages).toHaveBeenCalledWith([1]);
    expect(reports).toHaveLength(1);
    expect(reports[0].id).toBe(1);
  });

  it("na exportação pede os utilizadores sem repetidos nem nulos", async () => {
    repo.getQuestionsByOrg.mockResolvedValue([QUIZ]);
    repo.getQuestionMessages.mockResolvedValue([
      { question_id: 1, user_id: 10 },
      { question_id: 1, user_id: null },
    ]);
    repo.getQuestionAnswers.mockResolvedValue([{ question_id: 1, user_id: 10 }]);

    await getQuestionExportByOrg(7);

    expect(repo.getUsersWithTags).toHaveBeenCalledWith([10]);
    expect(repo.getAssistantNamesByOrg).toHaveBeenCalledWith(7);
  });

  it("recusa um veredicto que não existe, sem tocar na base de dados", async () => {
    await expect(
      correctAnswerVerdict({ answerId: 3, orgId: 7, adminVerdict: "ótima" }),
    ).rejects.toMatchObject({ status: 400 });
    expect(repo.updateQuestionAnswerAdminVerdict).not.toHaveBeenCalled();
  });
});

describe("routes de questions (contrato HTTP igual ao de antes)", () => {
  it("PATCH answers/[id]: veredicto inválido → 400 com a mesma mensagem", async () => {
    const res = await patchAnswer(patchRequest({ orgId: 7, adminVerdict: "ótima" }), {
      params: Promise.resolve({ id: "3" }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "adminVerdict must be one of completa, parcial, incompleta or null",
    });
  });

  it("PATCH answers/[id]: resposta de outra organização → 404 Answer not found", async () => {
    repo.updateQuestionAnswerAdminVerdict.mockResolvedValue(null);

    const res = await patchAnswer(patchRequest({ orgId: 7, adminVerdict: "parcial" }), {
      params: Promise.resolve({ id: "3" }),
    });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Answer not found" });
  });

  it("PATCH answers/[id]: null volta ao veredicto da IA e devolve { ok, item }", async () => {
    repo.updateQuestionAnswerAdminVerdict.mockResolvedValue({ id: 3, admin_verdict: null });

    const res = await patchAnswer(patchRequest({ orgId: 7 }), {
      params: Promise.resolve({ id: "3" }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, item: { id: 3, admin_verdict: null } });
    expect(repo.updateQuestionAnswerAdminVerdict).toHaveBeenCalledWith({
      id: 3,
      orgId: 7,
      adminVerdict: null,
    });
  });

  it("GET report-detail: pergunta inexistente → 404 Question not found", async () => {
    repo.getQuestionInOrg.mockResolvedValue(null);

    const res = await getDetail({
      url: "http://localhost/api/questions/report-detail?orgId=7&questionId=99",
    });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Question not found" });
  });
});
