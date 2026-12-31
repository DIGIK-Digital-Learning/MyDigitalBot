"use client";

import { useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import {
  BROADCAST_MEDIA_ACCEPT,
  broadcastMediaPathFromUrl,
  broadcastMediaRejection,
  isWhatsappImageTooLarge,
  whatsappUnsupportedFile,
} from "@/lib/uploads/broadcastMedia";
import { formatMegabytes, missingMediaSpace } from "@/lib/uploads/mediaSpace";

import { fetchMediaUsage, releaseMedia } from "../media/lib/media.api";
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
 * plano (#187) e do espaço. Um ficheiro acabado de carregar que se tira antes
 * de enviar é eliminado, para não ficar a ocupar espaço.
 */
export default function useComposerAttachments({
  orgId,
  channel,
  translation,
  showAlert,
  composerFiles,
  allFiles,
  setComposerFiles,
  filesPerMessageLimit,
  fileSizeLimitMb,
  fileSizeLimitBytes,
}) {
  const fileInputRef = useRef(null);
  const thumbInputRef = useRef(null);
  const locale = useLocale();
  const { can } = usePermissions();
  /* URLs carregados aqui e ainda não enviados: só estes se podem libertar. */
  const uploadedHere = useRef(new Set());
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

    await requireSpaceFor(pickedFiles);

    try {
      const uploaded = await uploadBroadcastFiles(orgId, pickedFiles, contentTypeOf);
      uploaded.forEach((file) => uploadedHere.current.add(file.url));
      return uploaded;
    } catch (error) {
      error?.uploaded?.forEach((file) => releaseUrl(file.url));
      throw error;
    }
  };

  /*
   * Recusa antes de carregar, com o que falta e como libertar espaço. Quem
   * garante o limite é a base de dados; se não se souber o espaço, segue.
   */
  async function requireSpaceFor(pickedFiles) {
    const usage = await fetchMediaUsage(orgId);
    const missing = missingMediaSpace(usage, pickedFiles);
    if (!missing) return;

    const what = translation("Broadcast.composer.noSpace", {
      count: pickedFiles.length,
      missing: formatMegabytes(missing, locale, { roundUp: true }),
      used: formatMegabytes(usage.usedBytes, locale),
      limit: formatMegabytes(usage.limitBytes, locale),
    });
    const how = translation(
      can(PERMISSIONS.MEDIA_EDIT) ? "Media.space.howToFree" : "Media.space.askManager",
    );

    throw Object.assign(new Error(`${what} ${how}`), { code: "space" });
  }

  function showUploadError(error) {
    const noSpace = error?.code === "space";

    return showAlert({
      title: translation(noSpace ? "Broadcast.composer.noSpaceTitle" : "Common.error"),
      message: error.message,
      tone: noSpace ? "warning" : "danger",
    });
  }

  function releaseUrl(url) {
    const path = broadcastMediaPathFromUrl(url);
    if (path) void releaseMedia({ orgId, path });
  }

  /* Liberta o que foi carregado aqui e não está noutro passo da sequência. */
  function releaseUnused(urls) {
    for (const url of urls) {
      if (!uploadedHere.current.has(url)) continue;

      const uses = allFiles.filter((f) => f.url === url || f.thumbnailUrl === url);
      if (uses.length > 1) continue;

      uploadedHere.current.delete(url);
      releaseUrl(url);
    }
  }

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
      await showUploadError(err);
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
      await showUploadError(err);
    } finally {
      setThumbForVideoUrl(null);
      if (thumbInputRef.current) thumbInputRef.current.value = "";
    }
  }

  function removeThumbnail(videoUrl) {
    const video = composerFiles.find((f) => f.url === videoUrl);
    if (video?.thumbnailUrl) releaseUnused([video.thumbnailUrl]);

    setComposerFiles((prev) =>
      prev.map((f) => (f.url === videoUrl ? { ...f, thumbnailUrl: null } : f)),
    );
  }

  function removeFile(url) {
    const file = composerFiles.find((f) => f.url === url);
    releaseUnused([url, file?.thumbnailUrl].filter(Boolean));

    setComposerFiles((prev) => prev.filter((f) => f.url !== url));
  }

  /* Imagem criada com IA: segue pelo mesmo upload das escolhidas. */
  async function attachSuggestedImage(file) {
    /* Ficheiros por mensagem (#187): sem lugar, a imagem fica por usar. */
    if (!(await acceptComposerFiles(1))) {
      throw new Error("Plan limit reached: filesPerMessage");
    }

    try {
      const uploaded = await supabaseUpload([file]);
      setComposerFiles((prev) => [...prev, ...uploaded]);
    } catch (error) {
      /* O balão só diz que falhou; a falta de espaço precisa de explicação. */
      if (error?.code === "space") {
        await showUploadError(error);
      }
      throw error;
    }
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
    /* Ao enviar: a partir daqui, nenhum destes ficheiros se elimina sozinho. */
    keepUploadedFiles: () => uploadedHere.current.clear(),
  };
}
