"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchAdminOverview } from "@/lib/admin/admin.api";

import { onlyDigits, planDraft } from "../lib/platformAdmin.helpers";

/**
 * Organizações, planos e os campos dos limites de cada plano.
 * `status`: loading | ready | forbidden | failed.
 */
export default function useAdminOverview() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading");
  const [drafts, setDrafts] = useState({});

  const load = useCallback(async () => {
    try {
      const overview = await fetchAdminOverview();
      setData(overview);
      setDrafts(
        Object.fromEntries(
          overview.plans.map((plan) => [plan.id, planDraft(plan)]),
        ),
      );
      setStatus("ready");
    } catch (error) {
      setStatus(
        error.status === 403 || error.status === 401 ? "forbidden" : "failed",
      );
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function setDraft(planId, name, value) {
    setDrafts((prev) => ({
      ...prev,
      [planId]: { ...prev[planId], [name]: onlyDigits(value) },
    }));
  }

  return { data, status, drafts, setDraft, load };
}
