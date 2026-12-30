"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import useRefreshOnReturn from "@/app/hooks/useRefreshOnReturn";

import { fetchAllOrgUsers, fetchScheduledItems } from "../lib/scheduled.api";
import { normalizeUser } from "../lib/recipient.helpers";
import { normalizeBroadcast, normalizeChain } from "../lib/scheduled.helpers";

/*
 * A lista das agendadas e das sequências da organização, e os utilizadores
 * (para escolher destinatários na edição).
 */
export default function useScheduledItems({
  orgId,
  orgLoading,
  translation,
  showAlert,
  reloadPlanUsage,
}) {
  const t = translation;

  const showAlertRef = useRef(showAlert);

  useEffect(() => {
    showAlertRef.current = showAlert;
  }, [showAlert]);

  const [items, setItems] = useState([]);
  /* Quantas sequências já acabaram, e quantas vezes a lista foi lida. */
  const [closed, setClosed] = useState({ total: 0, failed: 0 });
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [orgUsers, setOrgUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);

  /*
   * `silent`: ao voltar à página (#236) a tabela troca sem mostrar o
   * carregamento (as sequências abertas ficam abertas) e sem aviso se falhar.
   */
  const loadItems = useCallback(
    async ({ silent = false } = {}) => {
      /* O contador do limite acompanha a lista (cancelar, apagar, editar). */
      reloadPlanUsage();

      if (!orgId) return;

      if (!silent) {
        setLoading(true);
        setError("");
      }

      try {
        const {
          broadcasts,
          chains,
          closed: closedCounts,
        } = await fetchScheduledItems(orgId);

        setItems([
          ...broadcasts.map(normalizeBroadcast),
          ...chains.map(normalizeChain),
        ]);
        setClosed(closedCounts);
        setVersion((previous) => previous + 1);
        setError("");
      } catch (err) {
        console.warn("[Scheduled] load items error:", err);
        if (silent) return;

        setError(t("Errors.load"));

        await showAlertRef.current({
          title: t("Alerts.loadError.title"),
          message: t("Alerts.loadError.message"),
          tone: "danger",
        });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orgId, t, reloadPlanUsage],
  );

  useRefreshOnReturn(
    useCallback(() => loadItems({ silent: true }), [loadItems]),
  );

  useEffect(() => {
    if (orgLoading) return;
    if (!orgId) {
      setLoading(false);
      return;
    }

    loadItems();
  }, [orgId, orgLoading, loadItems]);

  useEffect(() => {
    if (!orgId) return;

    let cancelled = false;

    async function loadUsers() {
      setUsersLoading(true);

      try {
        const all = await fetchAllOrgUsers(orgId, () => cancelled);

        if (all === null) return;

        setOrgUsers(
          all.map((user) => normalizeUser(user, t("EditModal.unnamedUser"))),
        );
      } catch (err) {
        console.warn("[Scheduled] load users error:", err);

        if (!cancelled) {
          setOrgUsers([]);

          await showAlertRef.current({
            title: t("Alerts.usersLoadError.title"),
            message: t("Alerts.usersLoadError.message"),
            tone: "danger",
          });
        }
      } finally {
        if (!cancelled) setUsersLoading(false);
      }
    }

    loadUsers();

    return () => {
      cancelled = true;
    };
  }, [orgId, t]);

  return {
    items,
    setItems,
    closed,
    version,
    loading,
    error,
    setError,
    loadItems,
    orgUsers,
    usersLoading,
  };
}
