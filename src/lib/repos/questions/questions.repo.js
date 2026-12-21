import { getRepositoryReadClient } from "@/lib/db/readAccess";
import { getSupabaseAdminClient } from "@/lib/db/admin";

const QUESTION_SELECT = `
  id,
  organization_id,
  kind,
  body,
  options,
  feedback_correct,
  feedback_incorrect,
  expected_answer,
  ai_evaluation,
  scheduled_broadcast_id,
  send_group_id,
  created_by_user_id,
  expires_at,
  created_at
`;

const ANSWER_SELECT = `
  id,
  question_id,
  organization_id,
  user_id,
  message_id,
  inbound_message_id,
  answer_text,
  option_index,
  is_correct,
  verdict,
  ai_feedback,
  admin_verdict,
  review_needed,
  answered_at
`;

function toIso(value) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

export async function createQuestion({
  organizationId,
  kind,
  body,
  options = null,
  feedbackCorrect = null,
  feedbackIncorrect = null,
  expectedAnswer = null,
  aiEvaluation = true,
  scheduledBroadcastId = null,
  sendGroupId = null,
  createdByUserId = null,
  expiresAt,
}) {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("question")
    .insert([
      {
        organization_id: organizationId,
        kind,
        body,
        options,
        feedback_correct: feedbackCorrect || null,
        feedback_incorrect: feedbackIncorrect || null,
        expected_answer: expectedAnswer || null,
        ai_evaluation: aiEvaluation !== false,
        scheduled_broadcast_id: scheduledBroadcastId,
        send_group_id: sendGroupId,
        created_by_user_id: createdByUserId,
        expires_at: toIso(expiresAt),
      },
    ])
    .select(QUESTION_SELECT)
    .single();

  if (error) throw error;
  return data;
}

export async function getQuestionById(id) {
  const supabase = getRepositoryReadClient();
  if (!id) return null;

  const { data, error } = await supabase
    .from("question")
    .select(QUESTION_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}

export async function getQuestionsByIds(ids = []) {
  const supabase = getRepositoryReadClient();
  const clean = [...new Set((ids || []).filter(Boolean))];

  if (!clean.length) return [];

  const { data, error } = await supabase
    .from("question")
    .select(QUESTION_SELECT)
    .in("id", clean);

  if (error) throw error;
  return data || [];
}

export async function getQuestionAnswer(questionId, userId) {
  const supabase = getRepositoryReadClient();
  if (!questionId || !userId) return null;

  const { data, error } = await supabase
    .from("question_answer")
    .select(ANSWER_SELECT)
    .eq("question_id", questionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}

/** Guarda a avaliação depois de reservar atomicamente a primeira resposta. */
export async function updateQuestionAnswerEvaluation(
  id,
  { verdict = null, aiFeedback = null, reviewNeeded = false },
) {
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase
    .from("question_answer")
    .update({ verdict, ai_feedback: aiFeedback, review_needed: reviewNeeded })
    .eq("id", id);
  if (error) throw error;
}

/**
 * Regista a primeira resposta de um contacto. Devolve null quando já havia
 * uma resposta a esta pergunta (violação da chave única).
 */
export async function createQuestionAnswer({
  questionId,
  organizationId,
  userId,
  messageId = null,
  inboundMessageId = null,
  answerText = null,
  optionIndex = null,
  isCorrect = null,
  verdict = null,
  aiFeedback = null,
  reviewNeeded = false,
}) {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("question_answer")
    .insert([
      {
        question_id: questionId,
        organization_id: organizationId,
        user_id: userId,
        message_id: messageId,
        inbound_message_id: inboundMessageId,
        answer_text: answerText,
        option_index: optionIndex,
        is_correct: isCorrect,
        verdict,
        ai_feedback: aiFeedback,
        review_needed: Boolean(reviewNeeded),
      },
    ])
    .select(ANSWER_SELECT)
    .single();

  if (error) {
    if (error.code === "23505") return null;
    throw error;
  }

  return data;
}

/**
 * Leituras para os relatórios de perguntas. Só queries: quem junta os
 * dados e calcula os totais é services/questions/questions.service.js.
 */

/** Perguntas da organização, das mais recentes para as mais antigas. */
export async function getQuestionsByOrg(orgId) {
  const supabase = getRepositoryReadClient();
  const { data, error } = await supabase
    .from("question")
    .select(QUESTION_SELECT)
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

/** Uma pergunta, só se for da organização. */
export async function getQuestionInOrg({ orgId, questionId }) {
  const supabase = getRepositoryReadClient();
  const { data, error } = await supabase
    .from("question")
    .select(QUESTION_SELECT)
    .eq("organization_id", orgId)
    .eq("id", questionId)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}

/** Mensagens de envio das perguntas (uma por destinatário). */
export async function getQuestionMessages(questionIds) {
  const supabase = getRepositoryReadClient();
  if (!questionIds.length) return [];

  const { data, error } = await supabase
    .from("message")
    .select("question_id, user_id, channel, assistant_id, created_at")
    .in("question_id", questionIds)
    .in("role", ["assistant", "system"]);

  if (error) throw error;
  return data || [];
}

export async function getQuestionAnswers(questionIds) {
  const supabase = getRepositoryReadClient();
  if (!questionIds.length) return [];

  const { data, error } = await supabase
    .from("question_answer")
    .select(ANSWER_SELECT)
    .in("question_id", questionIds);

  if (error) throw error;
  return data || [];
}

/** Utilizadores por id, num Map com a chave em texto. */
export async function getUsersMap(userIds) {
  const supabase = getRepositoryReadClient();
  const ids = [...new Set(userIds.filter((id) => id != null))];

  if (!ids.length) return new Map();

  const { data, error } = await supabase
    .from("user")
    .select("id, name, email, phone_number")
    .in("id", ids);

  if (error) throw error;
  return new Map((data || []).map((user) => [String(user.id), user]));
}

/** Utilizadores com as etiquetas (para a exportação). */
export async function getUsersWithTags(userIds) {
  if (!userIds.length) return [];

  const supabase = getRepositoryReadClient();
  const { data, error } = await supabase
    .from("user")
    .select("id, name, email, phone_number, user_tag ( tag:tags ( name ) )")
    .in("id", userIds);

  if (error) throw error;
  return data || [];
}

/** Id e nome dos assistentes da organização. */
export async function getAssistantNamesByOrg(orgId) {
  const supabase = getRepositoryReadClient();
  const { data, error } = await supabase
    .from("assistant")
    .select("id, name")
    .eq("organization_id", orgId);

  if (error) throw error;
  return data || [];
}

/**
 * Correção manual do veredicto. Corrigir tira a resposta da lista de
 * revisão; null volta ao veredicto da IA.
 */
export async function updateQuestionAnswerAdminVerdict({
  id,
  orgId,
  adminVerdict,
}) {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("question_answer")
    .update({ admin_verdict: adminVerdict, review_needed: false })
    .eq("id", id)
    .eq("organization_id", orgId)
    .select(ANSWER_SELECT)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}
