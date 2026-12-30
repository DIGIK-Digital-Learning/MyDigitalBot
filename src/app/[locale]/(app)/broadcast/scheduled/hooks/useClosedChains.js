"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { fetchClosedChains } from "../lib/scheduled.api";
import { filterShowsClosedChains, normalizeChain } from "../lib/scheduled.helpers";

const EMPTY = { orgId: null, chains: new Map(), pages: {} };

/*
 * As sequências que já acabaram (#355). Só se pedem quando o filtro as mostra,
 * e por partes: a primeira ao escolher o filtro, as outras em «Mostrar mais».
 *
 * O que já veio fica guardado (uma sequência que acabou não volta a mudar).
 * `version` muda quando a lista principal é lida de novo: nessa altura pede-se
 * outra vez a primeira parte, para apanhar as que acabaram entretanto.
 */
export default function useClosedChains({ orgId, filter, version }) {
  const [data, setData] = useState(EMPTY);
  const [failedKey, setFailedKey] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const wanted = Boolean(orgId) && version > 0 && filterShowsClosedChains(filter);
  const current = data.orgId === orgId ? data : EMPTY;
  const page = current.pages[filter];
  const key = `${orgId}:${filter}:${version}`;
  const stale = wanted && page?.version !== version;

  const load = useCallback(
    async (before) => {
      const { chains, nextBefore } = await fetchClosedChains(orgId, {
        status: filter === "all" ? null : filter,
        before,
      });

      return (previous) => {
        const base = previous.orgId === orgId ? previous : { ...EMPTY, orgId };
        const known = base.pages[filter];
        const merged = new Map(base.chains);
        for (const chain of chains) merged.set(chain.id, normalizeChain(chain));

        return {
          orgId,
          chains: merged,
          pages: {
            ...base.pages,
            [filter]: {
              version,
              /* Ao reler a primeira parte, continua-se de onde se ia. */
              nextBefore: before || !known ? nextBefore : known.nextBefore,
            },
          },
        };
      };
    },
    [orgId, filter, version],
  );

  useEffect(() => {
    if (!stale || failedKey === key) return;

    let cancelled = false;

    load(null)
      .then((apply) => {
        if (!cancelled) setData(apply);
      })
      .catch((err) => {
        console.warn("[Scheduled] load finished chains error:", err);
        if (!cancelled) setFailedKey(key);
      });

    return () => {
      cancelled = true;
    };
  }, [stale, failedKey, key, load]);

  async function loadMore() {
    if (loadingMore || !page?.nextBefore) return;

    setLoadingMore(true);
    try {
      setData(await load(page.nextBefore));
      setFailedKey(null);
    } catch (err) {
      console.warn("[Scheduled] load more finished chains error:", err);
      setFailedKey(key);
    } finally {
      setLoadingMore(false);
    }
  }

  const items = useMemo(() => [...current.chains.values()], [current.chains]);
  const failed = wanted && failedKey === key;

  return {
    items,
    /* A primeira parte deste filtro ainda não chegou. */
    loading: wanted && !page && !failed,
    failed,
    retry: () => (page?.nextBefore && !stale ? loadMore() : setFailedKey(null)),
    hasMore: wanted && Boolean(page?.nextBefore),
    loadMore,
    loadingMore,
  };
}
