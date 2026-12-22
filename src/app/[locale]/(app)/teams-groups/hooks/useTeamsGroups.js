"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import { fetchTeamsGroups } from "../lib/teamsGroups.api";

/* Carrega os grupos do Teams da organização e avisa se falhar. */
export default function useTeamsGroups(orgId, orgLoading) {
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (orgLoading) return;

    /* Sem organização ainda: fica a carregar até o hook a resolver. */
    if (!orgId) return;

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError("");

        const nextItems = await fetchTeamsGroups(orgId);

        if (!alive) return;

        setItems(nextItems);
      } catch {
        if (!alive) return;

        const t = translationRef.current;
        setError(t("TeamsGroups.alerts.loadFailed.message"));

        void showAlertRef.current({
          title: t("TeamsGroups.alerts.loadFailed.title"),
          message: t("TeamsGroups.alerts.loadFailed.message"),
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
  }, [orgId, orgLoading, stopLoading]);

  return { items, loading, error };
}
