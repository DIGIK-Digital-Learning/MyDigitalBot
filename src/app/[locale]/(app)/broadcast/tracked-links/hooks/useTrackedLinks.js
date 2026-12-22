"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import usePlanLimits from "@/app/hooks/usePlanLimits";
import useSeenSince from "@/app/hooks/useSeenSince";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import useDeleteTrackedLink from "../../hooks/useDeleteTrackedLink";
import { fetchTrackedLinksOverview } from "../lib/trackedLinks.api";
import { filterSentLinks } from "../lib/trackedLinks.helpers";

/* Os links da organização: criados, enviados, filtros e páginas. */
export default function useTrackedLinks() {
  const { user } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const { stopLoading } = useGlobalLoader();
  const translation = useTranslations();
  const showAlert = useAlert();

  const showAlertRef = useRef(showAlert);
  useEffect(() => {
    showAlertRef.current = showAlert;
  }, [showAlert]);

  const [links, setLinks] = useState([]);
  const [q, setQ] = useState("");
  const [showDeleted, setShowDeleted] = useState(true);
  const [expanded, setExpanded] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  const { limits, usage, reload: reloadPlanUsage } = usePlanLimits(org?.id);
  const isNew = useSeenSince("seen.trackedLinks", org?.id);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
    reloadPlanUsage();
  }, [reloadPlanUsage]);

  const deleteLink = useDeleteTrackedLink(org?.id, { onDeleted: reload });

  useEffect(() => {
    if (orgLoading) return;

    if (!org?.id) {
      setLoading(false);
      stopLoading();

      void showAlertRef.current({
        title: translation("TrackedLinks.alerts.noOrg.title"),
        message: translation("TrackedLinks.alerts.noOrg.message"),
        tone: "warning",
      });

      return;
    }

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError("");

        const list = await fetchTrackedLinksOverview(org.id);

        if (!alive) return;
        setLinks(list);
      } catch {
        if (!alive) return;

        setError(translation("TrackedLinks.alerts.loadFailed.message"));
        void showAlertRef.current({
          title: translation("TrackedLinks.alerts.loadFailed.title"),
          message: translation("TrackedLinks.alerts.loadFailed.message"),
          tone: "danger",
        });
      } finally {
        if (alive) {
          setLoading(false);
          stopLoading();
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [org?.id, orgLoading, stopLoading, translation, attempt]);

  /* Links criados: os guardados e não eliminados (contam para o plano). */
  const createdLinks = useMemo(
    () => links.filter((link) => link.id && !link.deleted),
    [links],
  );

  /* Links enviados: um grupo por link com pelo menos um envio. */
  const sentLinks = useMemo(
    () => links.filter((link) => link.sends.length > 0),
    [links],
  );

  const filtered = useMemo(
    () => filterSentLinks(sentLinks, { q, showDeleted }),
    [sentLinks, q, showDeleted],
  );

  /* Uma pesquisa ou um filtro novo volta à primeira página. */
  useEffect(() => {
    setPage(1);
  }, [q, showDeleted, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  function toggle(rowKey) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  }

  const createdCount = usage?.trackedLinks ?? createdLinks.length;
  const createdLimit = limits?.trackedLinks;
  const createdFull = createdLimit != null && createdCount >= createdLimit;

  return {
    translation,
    orgId: org?.id,
    loading,
    error,
    isNew,
    reload,
    deleteLink,
    createOpen,
    setCreateOpen,
    createdLinks,
    createdCount,
    createdLimit,
    createdFull,
    sentCount: sentLinks.length,
    q,
    setQ,
    showDeleted,
    setShowDeleted,
    expanded,
    toggle,
    filtered,
    visible,
    page: currentPage,
    totalPages,
    setPage,
    pageSize,
    setPageSize,
  };
}
