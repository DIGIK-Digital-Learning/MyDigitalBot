"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import { useAlert } from "@/app/components/Alert/AlertProvider";
import useOrganization from "@/app/hooks/useOrganization";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";
import {
  DEFAULT_LOGO_URL,
  getOrganizationLogoUrl,
} from "@/lib/helpers/organizationLogo.helpers";
import { applyThemeVariables } from "@/lib/helpers/theme.helpers";

import { fetchOrganizationSettings, saveOrganizationSettings } from "../lib/settings.api";
import { EMPTY_FORM, toForm, validateSettingsForm } from "../lib/settingsForm";

/**
 * Definições da organização: carregar, editar, validar e gravar, mais o
 * logótipo e o favicon. Depois de gravar aplica o tema, avisa o resto da
 * app (`organization:updated`) e pede ao Next para reler o título e o ícone.
 */
export default function useOrganizationSettings({ section }) {
  const t = useTranslations("Settings");
  const loadErrorMessage = t("loadError");
  const organizationMissingMessage = t("organizationMissing");
  const showAlert = useAlert();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const { stopLoading } = useGlobalLoader();
  const orgId = org?.id;
  /*
   * O Histórico de atividade não usa as definições da organização. Sem isto,
   * quem pode ver o histórico mas não as definições (por exemplo, o Editor)
   * recebia «Forbidden» no lugar do histórico.
   */
  const needsSettings = section !== "activity";

  const [form, setForm] = useState(EMPTY_FORM);
  const [logoUrl, setLogoUrl] = useState(DEFAULT_LOGO_URL);
  const [faviconUrl, setFaviconUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState(null);

  const loadSettings = useCallback(async () => {
    if (!orgId) return;

    setLoading(true);
    setLoadError("");

    try {
      const item = await fetchOrganizationSettings(orgId, loadErrorMessage);

      setForm(toForm(item));
      setFaviconUrl(item?.favicon_url ?? null);
      setLogoUrl(getOrganizationLogoUrl(item?.logo_url));
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, [loadErrorMessage, orgId]);

  useEffect(() => {
    if (authLoading || orgLoading) return;
    if (!orgId) {
      setLoading(false);
      setLoadError(organizationMissingMessage);
      return;
    }
    if (!needsSettings) {
      setLoading(false);
      return;
    }
    loadSettings();
  }, [
    authLoading,
    loadSettings,
    needsSettings,
    orgId,
    organizationMissingMessage,
    orgLoading,
  ]);

  useEffect(() => {
    if (!authLoading && !orgLoading && !loading) stopLoading();
  }, [authLoading, loading, orgLoading, stopLoading]);

  function setField(field, value) {
    setFeedback(null);
    setForm((current) => ({ ...current, [field]: value }));
  }

  function setThemeColor(field, value) {
    setFeedback(null);
    setForm((current) => ({
      ...current,
      theme: { ...current.theme, [field]: value },
    }));
  }

  async function save(event) {
    event.preventDefault();
    setFeedback(null);

    const invalid = validateSettingsForm(form);
    if (invalid) {
      setFeedback({ tone: "error", message: t(`validation.${invalid}`) });
      return;
    }

    setSaving(true);

    try {
      const result = await saveOrganizationSettings(orgId, form);
      if (!result.ok) {
        /* 409: o tenant do Teams já é de outra organização. */
        const message =
          result.status === 409 ? t("validation.teamsConflict") : result.error;
        throw new Error(message || t("saveError"));
      }

      setForm(toForm(result.item));
      setFaviconUrl(result.item?.favicon_url ?? null);
      setLogoUrl(getOrganizationLogoUrl(result.item?.logo_url || logoUrl));
      applyThemeVariables(result.item?.theme);
      window.dispatchEvent(new CustomEvent("organization:updated"));
      router.refresh(); // re-resolve tab title/favicon metadata
      setFeedback({ tone: "success", message: t("saveSuccess") });
      void showAlert({
        title: t("saveSuccessTitle"),
        message: t("saveSuccess"),
        tone: "success",
      });
    } catch (error) {
      setFeedback({ tone: "error", message: error.message });
      void showAlert({
        title: t("saveErrorTitle"),
        message: error.message,
        tone: "danger",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleFaviconChange(item) {
    setFaviconUrl(item?.favicon_url ?? null);
    router.refresh();
  }

  function handleLogoChange(item) {
    setLogoUrl(getOrganizationLogoUrl(item?.logo_url));
    window.dispatchEvent(new CustomEvent("organization:updated"));
    router.refresh(); // re-resolve tab title/favicon metadata
  }

  return {
    org,
    orgId,
    loading: authLoading || loading || orgLoading,
    loadError,
    loadSettings,
    form,
    setField,
    setThemeColor,
    saving,
    feedback,
    save,
    logoUrl,
    faviconUrl,
    handleLogoChange,
    handleFaviconChange,
  };
}
