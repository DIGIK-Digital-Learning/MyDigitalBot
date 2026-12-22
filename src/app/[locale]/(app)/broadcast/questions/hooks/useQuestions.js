"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import { fetchQuestionReports, fetchQuestionsExport } from "../lib/questions.api";
import {
  KIND_FILTER_ALL,
  buildExportLabels,
  exportRowsFor,
  filterQuestions,
  toDateInputValue,
} from "../lib/questions.helpers";

/* A lista das perguntas: carregar, filtrar e exportar para Excel. */
export default function useQuestions() {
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

  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [kindFilter, setKindFilter] = useState(KIND_FILTER_ALL);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (orgLoading) return;

    /* Sem organização ainda: fica a carregar até o hook a resolver. */
    if (!org?.id) return;

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError("");

        const list = await fetchQuestionReports(org.id);

        if (!alive) return;

        setItems(list);
      } catch {
        if (!alive) return;

        const t = translationRef.current;
        setError(t("Questions.alerts.loadFailed.message"));

        void showAlertRef.current({
          title: t("Questions.alerts.loadFailed.title"),
          message: t("Questions.alerts.loadFailed.message"),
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
  }, [org?.id, orgLoading, stopLoading]);

  const hasFilters = Boolean(
    q.trim() || kindFilter !== KIND_FILTER_ALL || dateFrom || dateTo,
  );

  const filtered = useMemo(
    () => filterQuestions(items, { q, kindFilter, dateFrom, dateTo }),
    [items, q, kindFilter, dateFrom, dateTo],
  );

  const toReviewTotal = useMemo(
    () => items.reduce((sum, item) => sum + (item.reviewNeededCount || 0), 0),
    [items],
  );

  function clearFilters() {
    setQ("");
    setKindFilter(KIND_FILTER_ALL);
    setDateFrom("");
    setDateTo("");
  }

  /* Exporta as perguntas que estão na lista, com os filtros aplicados. */
  async function handleExport() {
    if (exporting || !org?.id) return;

    setExporting(true);

    try {
      const data = await fetchQuestionsExport(org.id);
      const { exportQuestionsExcel } = await import("../lib/questions.excel");

      await exportQuestionsExcel({
        data: exportRowsFor(data, filtered),
        labels: buildExportLabels(translation),
        fileName: `${translation("Questions.export.fileName")}-${toDateInputValue(new Date())}.xlsx`,
      });
    } catch {
      void showAlert({
        title: translation("Questions.export.failed.title"),
        message: translation("Questions.export.failed.message"),
        tone: "danger",
      });
    } finally {
      setExporting(false);
    }
  }

  return {
    translation,
    items,
    filtered,
    toReviewTotal,
    loading,
    error,
    exporting,
    handleExport,
    filters: {
      q,
      setQ,
      kindFilter,
      setKindFilter,
      dateFrom,
      setDateFrom,
      dateTo,
      setDateTo,
      hasFilters,
      clearFilters,
    },
  };
}
