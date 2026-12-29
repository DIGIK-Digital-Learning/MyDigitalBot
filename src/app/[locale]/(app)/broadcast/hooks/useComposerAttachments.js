"use client";

import { useMemo, useRef, useState } from "react";

import {
  BROADCAST_MEDIA_ACCEPT,
  broadcastMediaRejection,
  isWhatsappImageTooLarge,
  whatsappUnsupportedFile,
} from "@/lib/uploads/broadcastMedia";

import { uploadBroadcastFiles } from "../lib/broadcastUploads.api";
import {
  guessContentTypeFromName,
  isImageContentType,
  isVideoContentType,
} from "../lib/helpers";

const contentTypeOf = (file) =>
  file.type || guessContentTypeFromName(file.name);

/*
 * Anexos da mensagem (ou do passo aberto da sequência): escolher no
 * computador, juntar da multimédia, miniatura dos vídeos e os limites do
 * plano (#187).
 */
export default function useComposerAttachments({
  orgId,
  channel,
  translation,
  showAlert,
  composerFiles,
  setComposerFiles,
  filesPerMessageLimit,
  fileSizeLimitMb,
  fileSizeLimitBytes,
}) {
  const fileInputRef = useRef(null);
  const thumbInputRef = useRef(null);
  const [thumbForVideoUrl, setThumbForVideoUrl] = useState(null);
  /* Tipo escolhido em "Da multimédia" no menu "+"; null com a janela fechada. */
  const [mediaPickerKind, setMediaPickerKind] = useState(null);

  const imageFiles = useMemo(
    () => composerFiles.filter((f) => isImageContentType(f.contentType)),
    [composerFiles],
  );

  const videoFiles = useMemo(
    () => composerFiles.filter((f) => isVideoContentType(f.contentType)),
    [composerFiles],
  );

  const otherFiles = useMemo(
    () =>
      composerFiles.filter(
        (f) =>
          !isImageContentType(f.contentType) &&
          !isVideoContentType(f.contentType),
      ),
    [composerFiles],
  );

  const imageUrls = useMemo(() => imageFiles.map((f) => f.url), [imageFiles]);

  const supabaseUpload = async (pickedFiles) => {
    /* Valida todos antes de subir o primeiro, para não ficar meio envio. */
    for (const file of pickedFiles) {
      /*
       * Tamanho: o mais baixo entre o máximo técnico e o do plano (#187).
       * Hoje são os 50 MB do plano; um plano mais baixo passaria a mandar.
       */
      const reason =
        broadcastMediaRejection(contentTypeOf(file), file.size) ||
        (Number(file.size) > fileSizeLimitBytes ? "size" : null);

      /* No WhatsApp só seguem imagens (#338). */
      if (
        !reason &&
        channel === "whatsapp" &&
        whatsappUnsupportedFile([{ contentType: contentTypeOf(file) }])
      ) {
        throw new Error(
          translation("Broadcast.composer.whatsappFileNotSupported", {
            name: file.name,
          }),
        );
      }

      /* No WhatsApp, as imagens acima de 5 MB não chegam ao contacto. */
      if (
        !reason &&
        channel === "whatsapp" &&
        isWhatsappImageTooLarge({
          contentType: contentTypeOf(file),
          size: file.size,
        })
      ) {
        throw new Error(
          translation("Broadcast.composer.whatsappImageTooLarge", {
            name: file.name,
          }),
        );
      }

      if (reason) {
        throw new Error(
          translation(
            reason === "size"
              ? "Broadcast.composer.fileTooLarge"
              : "Broadcast.composer.fileTypeNotAllowed",
            { name: file.name, limit: fileSizeLimitMb },
          ),
        );
      }
    }

    return uploadBroadcastFiles(orgId, pickedFiles, contentTypeOf);
  };

  /*
   * Ficheiros por mensagem (#187): quantos ainda cabem. Uma escolha que passe
   * o limite é recusada inteira, antes de enviar qualquer coisa para o
   * armazenamento, com o aviso de quantos ainda se podem juntar.
   */
  async function acceptComposerFiles(adding) {
    if (filesPerMessageLimit === null) return true;
    if (composerFiles.length + adding <= filesPerMessageLimit) return true;

    await showAlert({
      title: translation("Plans.limits.messageFilesTitle"),
      message: translation("Plans.limits.messageFilesRemaining", {
        remaining: Math.max(filesPerMessageLimit - composerFiles.length, 0),
        limit: filesPerMessageLimit,
      }),
      tone: "warning",
    });
    return false;
  }

  async function handlePickFiles(e) {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;

    if (!(await acceptComposerFiles(picked.length))) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      const uploaded = await supabaseUpload(picked);
      setComposerFiles((prev) => [...prev, ...uploaded]);
    } catch (err) {
      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function openFilePicker(accept = BROADCAST_MEDIA_ACCEPT.image) {
    const input = fileInputRef.current;
    if (!input) return;
    input.accept = accept;
    input.click?.();
  }

  function openThumbnailPicker(videoUrl) {
    setThumbForVideoUrl(videoUrl);

    setTimeout(() => {
      thumbInputRef.current?.click?.();
    }, 0);
  }

  async function handlePickThumbnail(e) {
    const picked = Array.from(e.target.files || []);

    if (!picked.length || !thumbForVideoUrl) {
      if (thumbInputRef.current) thumbInputRef.current.value = "";
      return;
    }

    try {
      const img = picked[0];
      const uploaded = await supabaseUpload([img]);
      const thumb = uploaded[0];

      if (thumb?.url) {
        setComposerFiles((prev) =>
          prev.map((f) =>
            f.url === thumbForVideoUrl ? { ...f, thumbnailUrl: thumb.url } : f,
          ),
        );
      }
    } catch (err) {
      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });
    } finally {
      setThumbForVideoUrl(null);
      if (thumbInputRef.current) thumbInputRef.current.value = "";
    }
  }

  function removeThumbnail(videoUrl) {
    setComposerFiles((prev) =>
      prev.map((f) => (f.url === videoUrl ? { ...f, thumbnailUrl: null } : f)),
    );
  }

  function removeFile(url) {
    setComposerFiles((prev) => prev.filter((f) => f.url !== url));
  }

  /* Imagem criada com IA: segue pelo mesmo upload das escolhidas. */
  async function attachSuggestedImage(file) {
    /* Ficheiros por mensagem (#187): sem lugar, a imagem fica por usar. */
    if (!(await acceptComposerFiles(1))) {
      throw new Error("Plan limit reached: filesPerMessage");
    }

    const uploaded = await supabaseUpload([file]);
    setComposerFiles((prev) => [...prev, ...uploaded]);
  }

  /* Ficheiros escolhidos na multimédia; devolve false se ficaram por juntar. */
  async function addFromMediaPicker(picked) {
    /* Ficheiros por mensagem (#187): a escolha a mais fica por juntar. */
    if (!(await acceptComposerFiles(picked.length))) return false;

    /* No WhatsApp só seguem imagens (#338). */
    const unsupported =
      channel === "whatsapp" ? whatsappUnsupportedFile(picked) : null;
    if (unsupported) {
      await showAlert({
        title: translation("Common.error"),
        message: translation("Broadcast.composer.whatsappFileNotSupported", {
          name: unsupported.name,
        }),
        tone: "warning",
      });
      return false;
    }

    /* No WhatsApp, as imagens acima de 5 MB não chegam ao contacto. */
    const tooLarge =
      channel === "whatsapp" ? picked.find(isWhatsappImageTooLarge) : null;
    if (tooLarge) {
      await showAlert({
        title: translation("Common.error"),
        message: translation("Broadcast.composer.whatsappImageTooLarge", {
          name: tooLarge.name,
        }),
        tone: "warning",
      });
      return false;
    }

    setComposerFiles((prev) => [...prev, ...picked]);
    return true;
  }

  return {
    fileInputRef,
    thumbInputRef,
    mediaPickerKind,
    setMediaPickerKind,
    imageFiles,
    videoFiles,
    otherFiles,
    imageUrls,
    handlePickFiles,
    handlePickThumbnail,
    openFilePicker,
    openThumbnailPicker,
    removeThumbnail,
    removeFile,
    attachSuggestedImage,
    addFromMediaPicker,
  };
}
