"use client";

import { useEffect, useState } from "react";

import { fetchOrgAssistants, fetchTags } from "../lib/users.api";

/**
 * Assistentes e tags da organização, para a lista, os filtros e os modais.
 * Se um pedido falha, a lista fica vazia e aparece um aviso.
 */
export default function useUsersReferenceData({ orgId, ready, translation, showAlertRef }) {
  const [assistants, setAssistants] = useState([]);
  const [tags, setTags] = useState([]);

  useEffect(() => {
    if (!ready || !orgId) return;

    let alive = true;

    (async () => {
      try {
        const data = await fetchOrgAssistants(orgId);
        if (!alive) return;
        setAssistants(data);
      } catch (err) {
        console.warn("[Users] assistants load error:", err);

        if (!alive) return;

        setAssistants([]);

        if (typeof showAlertRef.current === "function") {
          await showAlertRef.current({
            title: translation("Users.alerts.assistantsLoadFailed.title"),
            message: translation("Users.alerts.assistantsLoadFailed.message"),
            tone: "danger",
          });
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [ready, orgId, translation, showAlertRef]);

  useEffect(() => {
    if (!orgId) return;

    let alive = true;

    (async () => {
      try {
        const data = await fetchTags(orgId);
        if (!alive) return;
        setTags(data);
      } catch (err) {
        console.warn("[Users] tags load error:", err);

        if (!alive) return;

        setTags([]);

        if (typeof showAlertRef.current === "function") {
          await showAlertRef.current({
            title: translation("Users.alerts.tagsLoadFailed.title"),
            message: translation("Users.alerts.tagsLoadFailed.message"),
            tone: "danger",
          });
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [orgId, translation, showAlertRef]);

  return { assistants, tags, setTags };
}
