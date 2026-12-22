"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import { fetchQuestionDetail, updateAnswerVerdict } from "../lib/questions.api";
import {
  ANSWER_FILTER_ALL,
  answerKey,
  applyVerdict,
  buildDistribution,
  hasOptions,
  matchesContact,
} from "../lib/questionDetail.helpers";

/* Os resultados de uma pergunta: carregar, filtrar e corrigir veredictos. */
export default function useQuestionDetail() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const { stopLoading } = useGlobalLoader();
  const translation = useTranslations();
  const showAlert = useAlert();

  /* Refs para o efeito de carregamento não depender destas funções. */
  const showAlertRef = useRef(showAlert);
  const translationRef = useRef(translation);

  useEffect(() => {
    showAlertRef.current = showAlert;
    translationRef.current = translation;
  }, [showAlert, translation]);

  const questionId = searchParams.get("questionId") || "";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null);
  const [q, setQ] = useState("");
  const [answerFilter, setAnswerFilter] = useState(ANSWER_FILTER_ALL);

  useEffect(() => {
    if (orgLoading) return;

    /* Sem organização ainda: fica a carregar até o hook a resolver. */
    if (!org?.id) return;

    const t = translationRef.current;

    if (!questionId) {
      setLoading(false);
      stopLoading();
      setError(t("Questions.detail.alerts.missingQuestion.message"));

      return;
    }

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError("");

        const result = await fetchQuestionDetail(org.id, questionId);

        if (!alive) return;

        setData(result);
      } catch {
        if (!alive) return;

        setError(t("Questions.detail.alerts.loadFailed.message"));

        void showAlertRef.current({
          title: t("Questions.detail.alerts.loadFailed.title"),
          message: t("Questions.detail.alerts.loadFailed.message"),
          tone: "danger",
        });
      } finally {
        if (!alive) return;

        setLoading(false);
        stopLoading();
      }
    })();

    return () => {
      alive = false;
    };
  }, [org?.id, orgLoading, questionId, stopLoading]);

  const summary = useMemo(() => data?.summary || null, [data]);
  const answered = useMemo(() => data?.answered || [], [data]);
  const notAnswered = useMemo(() => data?.notAnswered || [], [data]);

  /*
   * Corrige o veredicto de uma resposta aberta. Vazio volta ao veredicto
   * da IA. Corrigir tira a resposta da lista de revisão.
   */
  async function changeVerdict(answer, value) {
    const adminVerdict = value || null;

    setSavingId(answer.answerId);

    try {
      await updateAnswerVerdict(org.id, answer.answerId, adminVerdict);

      setData((current) =>
        current
          ? applyVerdict(current, answer.answerId, adminVerdict)
          : current,
      );
    } catch {
      void showAlertRef.current({
        title: translation("Questions.detail.alerts.updateFailed.title"),
        message: translation("Questions.detail.alerts.updateFailed.message"),
        tone: "danger",
      });
    } finally {
      setSavingId(null);
    }
  }

  function verdictLabel(verdict) {
    return translation(`Questions.detail.verdicts.${verdict || "none"}`);
  }

  const distribution = buildDistribution({ summary, verdictLabel });

  /*
   * Filtro por resposta: as opções (quiz e sondagem) ou o veredicto em
   * vigor (pergunta aberta). As chaves são as da distribuição.
   */
  const answerOptions = [
    {
      value: ANSWER_FILTER_ALL,
      label: translation("Questions.detail.filters.allAnswers"),
    },
    ...distribution.map((row) => ({ value: row.key, label: row.label })),
  ];

  const term = q.trim().toLowerCase();
  const hasAnswerFilter = answerFilter !== ANSWER_FILTER_ALL;
  const hasFilters = Boolean(term || hasAnswerFilter);

  const shownAnswered = answered.filter(
    (item) =>
      matchesContact(item, term) &&
      (!hasAnswerFilter || answerKey(item, hasOptions(summary)) === answerFilter),
  );

  /* Quem não respondeu não tem resposta: sai quando se filtra por ela. */
  const shownNotAnswered = hasAnswerFilter
    ? []
    : notAnswered.filter((item) => matchesContact(item, term));

  function clearFilters() {
    setQ("");
    setAnswerFilter(ANSWER_FILTER_ALL);
  }

  return {
    translation,
    loading,
    error,
    summary,
    distribution,
    answered,
    notAnswered,
    shownAnswered,
    shownNotAnswered,
    savingId,
    changeVerdict,
    verdictLabel,
    filters: {
      q,
      setQ,
      answerFilter,
      setAnswerFilter,
      answerOptions,
      hasAnswerFilter,
      hasFilters,
      clearFilters,
    },
  };
}
