/**
 * Relatórios e correção de respostas a perguntas.
 *
 * O repo faz as leituras; aqui juntam-se os dados e aplicam-se as regras
 * (que veredictos são válidos, o que conta como "não encontrado"). Os
 * cálculos propriamente ditos são funções puras em questionReports.js e
 * questionExport.js, testadas sem base de dados.
 *
 * Os erros são lançados com status HTTP (throwHttpError); a route
 * traduz com handleApiError.
 */
import { throwHttpError } from "@/lib/http/httpErrors";
import { VERDICTS } from "@/lib/questions/verdicts";
import {
  getAssistantNamesByOrg,
  getQuestionAnswers,
  getQuestionInOrg,
  getQuestionMessages,
  getQuestionsByOrg,
  getUsersMap,
  getUsersWithTags,
  updateQuestionAnswerAdminVerdict,
} from "@/lib/repos/questions/questions.repo";
import { buildQuestionExport } from "./questionExport";
import { buildQuestionDetail, buildQuestionReports } from "./questionReports";

/** Lista de perguntas da organização com os totais de respostas. */
export async function getQuestionReportsByOrg(orgId) {
  const questions = await getQuestionsByOrg(orgId);
  const ids = questions.map((question) => question.id);

  const [messages, answers] = await Promise.all([
    getQuestionMessages(ids),
    getQuestionAnswers(ids),
  ]);

  return buildQuestionReports({ questions, messages, answers });
}

/** Detalhe de uma pergunta: resumo, quem respondeu e quem não respondeu. */
export async function getQuestionReportDetail({ orgId, questionId }) {
  const question = await getQuestionInOrg({ orgId, questionId });
  if (!question) throwHttpError("Question not found", 404);

  const [messages, answers] = await Promise.all([
    getQuestionMessages([question.id]),
    getQuestionAnswers([question.id]),
  ]);

  const users = await getUsersMap([
    ...messages.map((row) => row.user_id),
    ...answers.map((row) => row.user_id),
  ]);

  return buildQuestionDetail({ question, messages, answers, users });
}

/**
 * Perguntas e respostas da organização para a exportação em Excel, com as
 * etiquetas de cada colaborador e os nomes dos assistentes.
 */
export async function getQuestionExportByOrg(orgId) {
  const questions = await getQuestionsByOrg(orgId);
  const ids = questions.map((question) => question.id);

  const [messages, answers, assistants] = await Promise.all([
    getQuestionMessages(ids),
    getQuestionAnswers(ids),
    getAssistantNamesByOrg(orgId),
  ]);

  const userIds = [
    ...new Set(
      [...messages, ...answers].map((row) => row.user_id).filter((id) => id != null),
    ),
  ];
  const userRows = await getUsersWithTags(userIds);

  const users = new Map(
    userRows.map((user) => [
      String(user.id),
      {
        ...user,
        tags: (user.user_tag || [])
          .map((link) => link.tag?.name)
          .filter(Boolean)
          .join(", "),
      },
    ]),
  );

  return buildQuestionExport({
    questions,
    messages,
    answers,
    users,
    assistantNames: new Map(assistants.map((row) => [String(row.id), row.name])),
  });
}

/**
 * Correção manual do veredicto de uma resposta a pergunta aberta. Um valor
 * nulo volta ao veredicto da IA. Corrigir também tira a resposta da lista
 * de revisão.
 */
export async function correctAnswerVerdict({ answerId, orgId, adminVerdict }) {
  if (adminVerdict !== null && !VERDICTS.includes(adminVerdict)) {
    throwHttpError(`adminVerdict must be one of ${VERDICTS.join(", ")} or null`, 400);
  }

  const item = await updateQuestionAnswerAdminVerdict({ id: answerId, orgId, adminVerdict });
  if (!item) throwHttpError("Answer not found", 404);

  return item;
}
