"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import { fetchTrackedLinkDetail } from "../lib/trackedLinks.api";

/* Os resultados de um envio: quem clicou e quem não clicou. */
export default function useTrackedLinkDetail() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const { stopLoading } = useGlobalLoader();
  const translation = useTranslations("TrackedLinks.detail");
  const showAlert = useAlert();

  const showAlertRef = useRef(showAlert);

  useEffect(() => {
    showAlertRef.current = showAlert;
  }, [showAlert]);

  const sendGroupId = searchParams.get("sendGroupId") || "";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (orgLoading) return;

    if (!org?.id) {
      setLoading(false);
      stopLoading();

      void showAlertRef.current({
        title: translation("alerts.noOrg.title"),
        message: translation("alerts.noOrg.message"),
        tone: "warning",
      });

      return;
    }

    if (!sendGroupId) {
      setLoading(false);
      stopLoading();
      setError(translation("alerts.missingSendGroup.message"));

      void showAlertRef.current({
        title: translation("alerts.missingSendGroup.title"),
        message: translation("alerts.missingSendGroup.message"),
        tone: "warning",
      });

      return;
    }

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError("");

        const result = await fetchTrackedLinkDetail(org.id, sendGroupId);

        if (!alive) return;

        setData(result);
      } catch {
        if (!alive) return;

        setError(translation("alerts.loadFailed.message"));

        void showAlertRef.current({
          title: translation("alerts.loadFailed.title"),
          message: translation("alerts.loadFailed.message"),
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
  }, [org?.id, orgLoading, sendGroupId, stopLoading, translation]);

  const summary = useMemo(() => data?.summary || null, [data]);
  const clicked = useMemo(() => data?.clicked || [], [data]);
  const notClicked = useMemo(() => data?.notClicked || [], [data]);

  return { translation, loading, error, summary, clicked, notClicked };
}
