"use client";

import { useEffect, useMemo, useState } from "react";

import {
  ACTIVE_FILTER,
  CHANNEL_OPTIONS,
  STATUS_OPTIONS,
  matchesStatusFilter,
  toDateInputValue,
} from "../lib/scheduled.helpers";

/* Pesquisa, filtros, páginas e números do topo da lista. */
export default function useScheduledFilters({ items, translation }) {
  const t = translation;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(ACTIVE_FILTER);
  const [channelFilter, setChannelFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return items.filter((item) => {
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
  }, [items, search, statusFilter, channelFilter, dateFilter]);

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
      total: items.length,
      scheduled: items.filter((item) => item.status === "scheduled").length,
      sending: items.filter((item) => item.status === "sending").length,
      running: items.filter((item) => item.status === "running").length,
      failed: items.filter((item) => item.status === "failed").length,
    };
  }, [items]);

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
