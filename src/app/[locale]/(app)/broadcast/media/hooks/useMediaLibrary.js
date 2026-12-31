"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";
import { mediaSpace } from "@/lib/uploads/mediaSpace";

import { deleteMedia, fetchMediaLibrary } from "../lib/media.api";

/* Os ficheiros da organização: carregar, pesquisar e apagar. */
export default function useMediaLibrary() {
  const { user } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const { stopLoading } = useGlobalLoader();
  const translation = useTranslations();
  const showAlert = useAlert();
  const confirm = useConfirm();

  /* Refs para o efeito de carregamento não depender destas funções. */
  const showAlertRef = useRef(showAlert);
  const translationRef = useRef(translation);

  useEffect(() => {
    showAlertRef.current = showAlert;
    translationRef.current = translation;
  }, [showAlert, translation]);

  const [items, setItems] = useState([]);
  const [limitBytes, setLimitBytes] = useState(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingPath, setDeletingPath] = useState(null);

  useEffect(() => {
    if (orgLoading) return;

    /* Sem organização ainda: fica a carregar até o hook a resolver. */
    if (!org?.id) return;

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError("");

        const library = await fetchMediaLibrary(org.id);

        if (!alive) return;

        setItems(library.items);
        setLimitBytes(library.usage?.limitBytes ?? null);
      } catch {
        if (!alive) return;

        const t = translationRef.current;
        setError(t("Media.alerts.loadFailed.message"));

        void showAlertRef.current({
          title: t("Media.alerts.loadFailed.title"),
          message: t("Media.alerts.loadFailed.message"),
          tone: "danger",
        });
      } finally {
        if (!alive) return;

        setLoading(false);
        stopLoading();
      }
    })();

    return () => {
      alive = false;
    };
  }, [org?.id, orgLoading, stopLoading]);

  const totalBytes = useMemo(
    () => items.reduce((sum, item) => sum + (item.size || 0), 0),
    [items],
  );

  /* Contado pela lista, para a barra mudar logo ao eliminar. */
  const space = mediaSpace({ usedBytes: totalBytes, limitBytes });

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;

    return items.filter((item) =>
      String(item.name || "").toLowerCase().includes(term),
    );
  }, [items, q]);

  async function handleDelete(item) {
    const ok = await confirm({
      title: translation("Media.confirm.title", { name: item.name }),
      message: translation("Media.confirm.message"),
      confirmText: translation("Common.delete"),
      cancelText: translation("Common.cancel"),
      tone: "danger",
    });

    if (!ok) return;

    setDeletingPath(item.path);

    try {
      const res = await deleteMedia({
        orgId: org.id,
        bucket: item.bucket,
        path: item.path,
      });

      if (res.status === 409) {
        /* Foi agendado entretanto: marca-o como em uso. */
        setItems((prev) =>
          prev.map((x) => (x.path === item.path ? { ...x, inUse: true } : x)),
        );

        await showAlert({
          title: translation("Media.alerts.inUse.title"),
          message: translation("Media.inUseHint"),
          tone: "warning",
        });

        return;
      }

      if (!res.ok) throw new Error("Failed to delete media.");

      setItems((prev) => prev.filter((x) => x.path !== item.path));
    } catch {
      await showAlert({
        title: translation("Media.alerts.deleteFailed.title"),
        message: translation("Media.alerts.deleteFailed.message"),
        tone: "danger",
      });
    } finally {
      setDeletingPath(null);
    }
  }

  return {
    translation,
    items,
    filtered,
    totalBytes,
    space,
    q,
    setQ,
    loading,
    error,
    deletingPath,
    handleDelete,
  };
}
