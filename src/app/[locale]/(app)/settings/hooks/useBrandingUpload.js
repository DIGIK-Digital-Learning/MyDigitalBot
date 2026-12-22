"use client";

import { useEffect, useState } from "react";

import { resetBrandingImage, uploadBrandingImage } from "../lib/settings.api";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_SIZE = 2 * 1024 * 1024;

/**
 * Escolher, pré-visualizar, enviar e repor o logótipo ou o favicon.
 * No favicon mede a imagem para avisar quando não é quadrada.
 */
export default function useBrandingUpload({ variant, orgId, onLogoChange, t, showAlert }) {
  const isFavicon = variant === "favicon";
  const [file, setFile] = useState(null);
  const [objectUrl, setObjectUrl] = useState(null);
  const [imageDimensions, setImageDimensions] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setImageDimensions(null);
    if (!file) {
      setObjectUrl(null);
      return undefined;
    }

    const nextUrl = URL.createObjectURL(file);
    setObjectUrl(nextUrl);
    let image;
    if (isFavicon) {
      image = new Image();
      image.onload = () => setImageDimensions({
        file,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      image.src = nextUrl;
    }
    return () => {
      if (image) image.onload = null;
      URL.revokeObjectURL(nextUrl);
    };
  }, [file, isFavicon]);

  function chooseFile(event) {
    const selected = event.target.files?.[0] ?? null;
    setFeedback(null);

    if (!selected) {
      setFile(null);
      return;
    }

    if (!ALLOWED_TYPES.has(selected.type)) {
      setFile(null);
      event.target.value = "";
      setFeedback({ tone: "error", message: t("invalidType") });
      return;
    }

    if (selected.size > MAX_SIZE) {
      setFile(null);
      event.target.value = "";
      setFeedback({ tone: "error", message: t("tooLarge") });
      return;
    }

    setFile(selected);
  }

  async function upload() {
    if (!file || !orgId) return;

    setBusy(true);
    setFeedback(null);

    try {
      const item = await uploadBrandingImage(variant, orgId, file, t("uploadError"));

      setFile(null);
      setFeedback({ tone: "success", message: t("uploadSuccess") });
      onLogoChange(item);
      void showAlert({
        title: t("uploadSuccessTitle"),
        message: t("uploadSuccess"),
        tone: "success",
      });
    } catch (error) {
      setFeedback({ tone: "error", message: error.message });
      void showAlert({
        title: t("uploadErrorTitle"),
        message: error.message,
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!orgId) return;

    setBusy(true);
    setFeedback(null);

    try {
      const item = await resetBrandingImage(variant, orgId, t("resetError"));

      setFile(null);
      setFeedback({ tone: "success", message: t("resetSuccess") });
      onLogoChange(item);
    } catch (error) {
      setFeedback({ tone: "error", message: error.message });
    } finally {
      setBusy(false);
    }
  }

  const nonSquare =
    isFavicon &&
    Boolean(file) &&
    imageDimensions?.file === file &&
    imageDimensions.width !== imageDimensions.height;

  return { file, objectUrl, busy, feedback, nonSquare, chooseFile, upload, reset };
}
