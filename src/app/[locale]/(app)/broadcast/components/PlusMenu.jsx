"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Building2,
  ChevronDown,
  FileText,
  FileVideo,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Plus,
  Sparkles,
  User,
} from "lucide-react";

import { BROADCAST_MEDIA_ACCEPT } from "@/lib/uploads/broadcastMedia";

import styles from "../broadcast.module.css";
import EmojiButton from "./EmojiButton";
import FormatToolbar from "./FormatToolbar";
import { ImageSuggestBar } from "./ImageSuggestInPhone";
import { SuggestBar } from "./SuggestInPhone";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

// O menu fica 42px acima do fundo do botão «+» (bottom: 42px no CSS).
const MENU_OFFSET = 42;
// Folga entre o topo do menu e o topo do telemóvel.
const MENU_MARGIN = 8;
// Mesmo num telemóvel muito baixo, o menu mostra pelo menos isto.
const MENU_MIN_HEIGHT = 160;

/* Cada tipo abre a escolha entre o computador e a multimédia. */
const FILE_KINDS = [
  { kind: "image", Icon: ImageIcon, labelKey: "Broadcast.composer.addImage" },
  { kind: "video", Icon: FileVideo, labelKey: "Broadcast.composer.addVideo" },
  {
    kind: "document",
    Icon: FileText,
    labelKey: "Broadcast.composer.addDocument",
  },
];

const VARIABLE_ICONS = {
  name: User,
  company: Building2,
  link: Link2,
};

/**
 * O "+" da barra inferior do telemóvel: junta imagens, vídeos, documentos,
 * links rastreados, sugestão de texto e imagem com IA, e variáveis. É o
 * mesmo em todos os tipos de mensagem.
 */
export default function PlusMenu({
  onAddFile,
  onPickFromMedia,
  onAddLink,
  onSuggestText,
  onCreateImage,
  variables = [],
  onInsertToken,
  translation,
  /*
   * Ficheiros por mensagem no limite (#187): os tipos de ficheiro e o
   * "Criar imagem" ficam desativados, com a explicação ao passar o rato.
   */
  filesFull = false,
  filesFullHint = undefined,
  /*
   * Tipos de ficheiro que o canal não envia (#338): no WhatsApp, vídeo e
   * documento ficam desativados, com o canal onde se podem usar.
   */
  unsupportedKinds = [],
  unsupportedHint = undefined,
}) {
  const [open, setOpen] = useState(false);
  const [expandedKind, setExpandedKind] = useState(null);
  const { can, lock } = usePermissions();
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setExpandedKind(null);
      return;
    }

    function onDoc(e) {
      if (wrapRef.current?.contains(e.target)) return;
      setOpen(false);
    }

    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // O menu abre para cima, dentro do telemóvel, que corta o que lhe sai por
  // cima (overflow: hidden). Medimos o espaço entre o fundo do menu e o topo
  // do primeiro antepassado que corta, e o menu nunca passa daí: o que não
  // couber desliza com a barra.
  const [maxHeight, setMaxHeight] = useState(null);

  useLayoutEffect(() => {
    if (!open || !wrapRef.current) return;

    const wrap = wrapRef.current;
    let clipTop = 0;
    for (let el = wrap.parentElement; el; el = el.parentElement) {
      if (getComputedStyle(el).overflowY !== "visible") {
        clipTop = el.getBoundingClientRect().top;
        break;
      }
    }

    const menuBottom = wrap.getBoundingClientRect().bottom - MENU_OFFSET;
    const space = menuBottom - Math.max(clipTop, 0) - MENU_MARGIN;
    setMaxHeight(Math.max(space, MENU_MIN_HEIGHT));
  }, [open]);

  function pick(action) {
    setOpen(false);
    action();
  }

  return (
    <div className={styles.plusWrap} ref={wrapRef}>
      <button
        type="button"
        className={styles.plusBtn}
        aria-label={translation("Broadcast.composer.add")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Plus size={18} />
      </button>

      {open && (
        <div
          className={styles.plusMenu}
          role="menu"
          style={maxHeight ? { maxHeight } : undefined}
        >
          {FILE_KINDS.map(({ kind, Icon, labelKey }) => {
            const unsupported = unsupportedKinds.includes(kind);
            const isExpanded = expandedKind === kind && !unsupported;
            const disabled = filesFull || unsupported;
            const disabledHint = unsupported
              ? unsupportedHint
              : filesFull
                ? filesFullHint
                : undefined;
            const teamsOnly = unsupported ? (
              <span className={styles.plusItemNote}>
                {translation("Broadcast.composer.teamsOnly")}
              </span>
            ) : null;

            /* Sem galeria disponível, vai direto ao computador. */
            if (!onPickFromMedia) {
              return (
                <button
                  key={kind}
                  type="button"
                  role="menuitem"
                  className={styles.plusItem}
                  disabled={disabled}
                  title={disabledHint}
                  onClick={() =>
                    pick(() => onAddFile(BROADCAST_MEDIA_ACCEPT[kind]))
                  }
                >
                  <Icon size={16} />
                  <span>{translation(labelKey)}</span>
                  {teamsOnly}
                </button>
              );
            }

            return (
              <div key={kind} className={styles.plusGroup}>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.plusItem}
                  aria-expanded={isExpanded}
                  disabled={disabled}
                  title={disabledHint}
                  onClick={() =>
                    setExpandedKind((prev) => (prev === kind ? null : kind))
                  }
                >
                  <Icon size={16} />
                  <span>{translation(labelKey)}</span>
                  {teamsOnly || (
                    <ChevronDown
                      size={14}
                      className={`${styles.plusChevron} ${
                        isExpanded ? styles.plusChevronOpen : ""
                      }`}
                      aria-hidden
                    />
                  )}
                </button>

                {isExpanded && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      className={`${styles.plusItem} ${styles.plusSubItem}`}
                      onClick={() =>
                        pick(() => onAddFile(BROADCAST_MEDIA_ACCEPT[kind]))
                      }
                    >
                      {translation("Broadcast.mediaPicker.fromComputer")}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`${styles.plusItem} ${styles.plusSubItem}`}
                      onClick={() => pick(() => onPickFromMedia(kind))}
                    >
                      {translation("Broadcast.mediaPicker.fromMedia")}
                    </button>
                  </>
                )}
              </div>
            );
          })}

          {onAddLink && (
            <button
              type="button"
              role="menuitem"
              className={styles.plusItem}
              onClick={() => pick(onAddLink)}
            >
              <Link2 size={16} />
              <span>{translation("Broadcast.composer.addLink")}</span>
            </button>
          )}

          {onSuggestText && (
            <button
              type="button"
              role="menuitem"
              className={styles.plusItem}
              onClick={() => pick(onSuggestText)}
              disabled={
                !can([PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS])
              }
              {...lock([PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS])}
            >
              <Sparkles size={16} />
              <span>{translation("Broadcast.suggest.title")}</span>
            </button>
          )}

          {onCreateImage && (
            <button
              type="button"
              role="menuitem"
              className={styles.plusItem}
              disabled={filesFull || !can(PERMISSIONS.IMAGE_AI)}
              title={filesFull ? filesFullHint : undefined}
              {...lock(PERMISSIONS.IMAGE_AI)}
              onClick={() => pick(onCreateImage)}
            >
              <ImagePlus size={16} />
              <span>{translation("Broadcast.image.title")}</span>
            </button>
          )}

          {variables.length > 0 && (
            <div className={styles.plusLabel}>
              {translation("Broadcast.composer.variables")}
            </div>
          )}

          {variables.map((v) => {
            const Icon = VARIABLE_ICONS[v.kind] || User;

            return (
              <button
                key={v.key}
                type="button"
                role="menuitem"
                className={styles.plusItem}
                onClick={() => pick(() => onInsertToken(v.key))}
              >
                <Icon size={16} />
                <span>{v.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/*
 * #235: os links rastreados fazem parte da mensagem, por isso o botão está na
 * barra da mensagem (antes estava junto de «Enviar agora | Agendar»). Mostra
 * quantos links há e abre o painel logo por baixo do telemóvel.
 */
function TrackedLinksButton({ active, count, onToggle, label }) {
  return (
    <button
      type="button"
      className={`${styles.formatBtn} ${styles.linksBtn}`}
      aria-label={label}
      aria-pressed={Boolean(active)}
      title={label}
      onClick={onToggle}
    >
      <Link2 size={17} aria-hidden="true" />
      {count > 0 ? (
        <span className={styles.linksBtnBadge} data-testid="links-count">
          {count}
        </span>
      ) : null}
    </button>
  );
}

/**
 * Barra inferior do telemóvel com o "+", os emojis, os links rastreados e os
 * botões de formatação.
 */
export function PlusMenuBar({ tools, translation }) {
  if (!tools) return null;

  if (tools.suggest?.active) {
    return <SuggestBar suggest={tools.suggest} translation={translation} />;
  }

  if (tools.imageSuggest?.active) {
    return (
      <ImageSuggestBar suggest={tools.imageSuggest} translation={translation} />
    );
  }

  return (
    <>
      <PlusMenu
        onAddFile={tools.onAddFile}
        onPickFromMedia={tools.onPickFromMedia}
        onAddLink={tools.onAddLink}
        onSuggestText={tools.suggest?.open}
        onCreateImage={tools.imageSuggest?.open}
        variables={tools.variables}
        onInsertToken={tools.onInsertToken}
        translation={translation}
        filesFull={Boolean(tools.messageLimits?.filesFull)}
        filesFullHint={tools.messageLimits?.filesFullHint}
        unsupportedKinds={tools.unsupportedFiles?.kinds}
        unsupportedHint={tools.unsupportedFiles?.hint}
      />
      <EmojiButton editorRef={tools.editorRef} translation={translation} />
      {tools.linksToggle ? (
        <TrackedLinksButton
          {...tools.linksToggle}
          label={translation("Broadcast.trackedLinks")}
        />
      ) : null}
      <FormatToolbar editorRef={tools.editorRef} translation={translation} />
    </>
  );
}
