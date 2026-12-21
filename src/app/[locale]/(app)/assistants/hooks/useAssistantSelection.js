"use client";

import { useCallback, useEffect, useState } from "react";

import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import {
  fetchAssistant,
  fetchAssistantStore,
  fetchAssistants,
} from "../lib/assistants.api";

/*
 * Lista de assistentes, o escolhido e a coleção de ficheiros dele.
 * `onDetailReset` corre sempre que o detalhe volta a carregar (limpa a
 * edição da coleção); tem de ser uma função estável.
 */
export default function useAssistantSelection({ orgId, ready, onDetailReset }) {
  const { stopLoading } = useGlobalLoader();

  const [assistants, setAssistants] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [vectorStore, setVectorStore] = useState(null);

  /*
   * Carregamentos. Enquanto a lista ou o assistente escolhido não chegam,
   * mostra-se um spinner em vez de "Sem assistentes ainda." ou "Seleciona um
   * assistente…", que davam a ideia errada de que não havia nenhum.
   */
  const [listLoaded, setListLoaded] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  // 1) fetch assistants when auth/org are ready
  useEffect(() => {
    if (!ready || !orgId) return;

    let alive = true;
    (async () => {
      try {
        const list = await fetchAssistants(orgId);
        if (!alive) return;

        setAssistants(list);
        if (!selectedId && list.length) setSelectedId(list[0].id);
      } catch (e) {
        console.error(e);
      } finally {
        if (alive) {
          setListLoaded(true);
          stopLoading();
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [ready, orgId, selectedId, stopLoading]);

  // 2) fetch details of current assistant
  const fetchOne = useCallback(
    async (id) => {
      if (!id) return;
      setDetailLoading(true);
      setSelected(null);
      setVectorStore(null);
      onDetailReset();

      try {
        const data = await fetchAssistant(id);
        setSelected(data);

        if (data && data.vectorStoreId) {
          setVectorStore(await fetchAssistantStore(id, data.vectorStoreId));
        }
      } catch (e) {
        console.error(e);
      } finally {
        setDetailLoading(false);
      }
    },
    [onDetailReset],
  );

  useEffect(() => {
    if (selectedId) fetchOne(selectedId);
  }, [selectedId, fetchOne]);

  /* Depois de criar: volta a ler a lista e escolhe o mais recente. */
  async function reloadAndSelectNewest() {
    const list = await fetchAssistants(orgId).catch(() => []);
    setAssistants(list);
    const newest = list[list.length - 1];
    setSelectedId(newest ? newest.id : null);
  }

  /* Depois de apagar: tira-o da lista e escolhe o primeiro que sobra. */
  function removeFromList(id) {
    const remaining = assistants.filter((a) => a.id !== id);
    setAssistants(remaining);
    setSelected(null);
    setSelectedId(remaining[0] ? remaining[0].id : null);
  }

  return {
    assistants,
    selectedId,
    setSelectedId,
    selected,
    setSelected,
    vectorStore,
    listLoaded,
    detailLoading,
    fetchOne,
    reloadAndSelectNewest,
    removeFromList,
  };
}
