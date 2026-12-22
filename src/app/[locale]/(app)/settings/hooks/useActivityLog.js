"use client";

import { useCallback, useEffect, useState } from "react";

import useRefreshOnReturn from "@/app/hooks/useRefreshOnReturn";

import { fetchAuditLog } from "../lib/activity.api";
import { ALL_AREAS, PAGE_SIZE, buildQueryString, totalPages } from "../lib/activity.helpers";

/**
 * Filtros, página e linhas do Histórico de atividade. Mudar um filtro volta
 * à primeira página; ao voltar à página (#236) atualiza sem piscar.
 */
export default function useActivityLog(orgId) {
  const [area, setArea] = useState(ALL_AREAS);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const hasFilters = area !== ALL_AREAS || Boolean(from) || Boolean(to);

  /* `silent`: ao voltar à página (#236) a tabela troca sem piscar. */
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!orgId) return;

    if (!silent) {
      setLoading(true);
      setLoadFailed(false);
    }

    try {
      const query = buildQueryString({
        orgId,
        area,
        from,
        to,
        page,
        pageSize: PAGE_SIZE,
      });

      const result = await fetchAuditLog(query);

      setItems(result.items);
      setTotal(result.total);
      setLoadFailed(false);
    } catch (err) {
      console.warn("[ActivityLog] load error:", err);
      /* Em silêncio, uma falha deixa ficar a tabela que já estava. */
      if (silent) return;
      setItems([]);
      setTotal(0);
      setLoadFailed(true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [orgId, area, from, to, page]);

  useEffect(() => {
    load();
  }, [load]);

  useRefreshOnReturn(useCallback(() => load({ silent: true }), [load]));

  const pages = totalPages(total, PAGE_SIZE);

  function changeArea(next) {
    setArea(next || ALL_AREAS);
    setPage(1);
  }

  function changeFrom(next) {
    setFrom(next);
    setPage(1);
  }

  function changeTo(next) {
    setTo(next);
    setPage(1);
  }

  function clearFilters() {
    setArea(ALL_AREAS);
    setFrom("");
    setTo("");
    setPage(1);
  }

  return {
    area,
    from,
    to,
    page,
    pages,
    total,
    items,
    loading,
    loadFailed,
    hasFilters,
    changeArea,
    changeFrom,
    changeTo,
    clearFilters,
    previousPage: () => setPage((current) => Math.max(1, current - 1)),
    nextPage: () => setPage((current) => Math.min(pages, current + 1)),
  };
}
