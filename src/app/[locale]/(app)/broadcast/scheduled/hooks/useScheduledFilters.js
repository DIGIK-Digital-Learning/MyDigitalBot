"use client";

import { useEffect, useMemo, useState } from "react";

import {
  CHANNEL_OPTIONS,
  STATUS_OPTIONS,
  filterIsUpcoming,
  matchesStatusFilter,
  toDateInputValue,
} from "../lib/scheduled.helpers";

/*
 * Pesquisa, filtros, páginas e números do topo da lista.
 *
 * `items` são as agendadas e as sequências abertas; `closedChains` as
 * sequências que já acabaram e que já vieram (#355). Os números do topo contam
 * todas, com `closed` (os totais do servidor), e não só as que já vieram.
 */
export default function useScheduledFilters({
  items,
  closedChains,
  closed,
  statusFilter,
  setStatusFilter,
  translation,
}) {
  const t = translation;

  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  const allItems = useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item]));
    /* Se acabou entretanto, vale o estado com que acabou. */
    for (const chain of closedChains) byId.set(chain.id, chain);
    return [...byId.values()];
  }, [items, closedChains]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    const matching = allItems.filter((item) => {
      const matchesSearch =
        !query ||
        item.message.toLowerCase().includes(query) ||
        item.channel.toLowerCase().includes(query) ||
        item.status.toLowerCase().includes(query) ||
        String(item.createdBy ?? "")
          .toLowerCase()
          .includes(query);

      const matchesStatus = matchesStatusFilter(item.status, statusFilter);
      const matchesChannel =
        channelFilter === "all" || item.channel === channelFilter;
      const matchesDate =
        !dateFilter || toDateInputValue(item.scheduledFor) === dateFilter;

      return matchesSearch && matchesStatus && matchesChannel && matchesDate;
    });

    /*
     * O que vai sair: a próxima primeiro. O que já saiu ou acabou: a mais
     * recente primeiro, para as mais antigas ficarem no fim.
     */
    const direction = filterIsUpcoming(statusFilter) ? 1 : -1;
    return matching.sort(
      (a, b) =>
        direction *
        ((Date.parse(a.scheduledFor) || 0) - (Date.parse(b.scheduledFor) || 0)),
    );
  }, [allItems, search, statusFilter, channelFilter, dateFilter]);

  /* Páginas: com muitas agendadas, a lista não cresce sem fim. */
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, channelFilter, dateFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () =>
      filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredItems, currentPage, pageSize],
  );

  const stats = useMemo(() => {
    return {
      total: items.length + closed.total,
      scheduled: items.filter((item) => item.status === "scheduled").length,
      sending: items.filter((item) => item.status === "sending").length,
      running: items.filter((item) => item.status === "running").length,
      failed:
        items.filter((item) => item.status === "failed").length + closed.failed,
    };
  }, [items, closed]);

  const channelOptions = useMemo(
    () =>
      CHANNEL_OPTIONS.map((option) => ({
        value: option,
        label: t(`Channels.${option}`),
      })),
    [t],
  );

  const statusOptions = useMemo(
    () =>
      STATUS_OPTIONS.map((option) => ({
        value: option,
        label: t(`Statuses.${option}`),
      })),
    [t],
  );

  return {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    channelFilter,
    setChannelFilter,
    dateFilter,
    setDateFilter,
    filteredItems,
    pageItems,
    page: currentPage,
    totalPages,
    setPage,
    pageSize,
    setPageSize,
    stats,
    channelOptions,
    statusOptions,
  };
}
