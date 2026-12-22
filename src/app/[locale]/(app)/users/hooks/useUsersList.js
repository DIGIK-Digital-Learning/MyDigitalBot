"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchUsersPage } from "../lib/users.api";
import { totalPagesFor } from "../lib/users.helpers";

/**
 * Uma página da lista de utilizadores, com a paginação.
 *
 * `refreshUsers(showSuccessAlert)` volta a pedir a página e o limite do
 * plano (o contador acompanha criar, apagar, ações em massa e importar).
 */
export default function useUsersList({
  orgId,
  ready,
  translation,
  showAlertRef,
  reloadPlanUsage,
}) {
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [totalUsers, setTotalUsers] = useState(0);

  const totalPages = totalPagesFor(totalUsers, pageSize);

  const refreshUsers = useCallback(
    async (showSuccessAlert = false) => {
      /* O contador acompanha criar, apagar, ações em massa e importação. */
      reloadPlanUsage();

      if (!orgId) {
        if (showSuccessAlert && typeof showAlertRef.current === "function") {
          await showAlertRef.current({
            title: translation("Users.alerts.noOrg.title"),
            message: translation("Users.alerts.noOrg.message"),
            tone: "warning",
          });
        }

        return;
      }

      setUsersLoading(true);

      try {
        const data = await fetchUsersPage(orgId, page, pageSize);

        setUsers(data.items);
        setTotalUsers(data.total);

        if (showSuccessAlert && typeof showAlertRef.current === "function") {
          await showAlertRef.current({
            title: translation("Users.alerts.usersRefreshSuccess.title"),
            message: translation("Users.alerts.usersRefreshSuccess.message"),
            tone: "success",
          });
        }
      } catch (err) {
        console.warn("[Users] refresh users error:", err);

        setUsers([]);
        setTotalUsers(0);

        if (typeof showAlertRef.current === "function") {
          await showAlertRef.current({
            title: translation("Users.alerts.usersLoadFailed.title"),
            message: translation("Users.alerts.usersLoadFailed.message"),
            tone: "danger",
          });
        }
      } finally {
        setUsersLoading(false);
      }
    },
    [orgId, page, pageSize, translation, reloadPlanUsage, showAlertRef],
  );

  useEffect(() => {
    if (!ready || !orgId) return;
    refreshUsers();
  }, [ready, orgId, refreshUsers]);

  /* Mudar o tamanho volta à primeira página. */
  const changePageSize = useCallback((value) => {
    setPageSize(Number(value));
    setPage(1);
  }, []);

  const previousPage = useCallback(() => setPage((p) => Math.max(1, p - 1)), []);
  const nextPage = useCallback(
    () => setPage((p) => Math.min(totalPages, p + 1)),
    [totalPages],
  );

  return {
    users,
    usersLoading,
    page,
    pageSize,
    totalUsers,
    totalPages,
    refreshUsers,
    changePageSize,
    previousPage,
    nextPage,
  };
}
