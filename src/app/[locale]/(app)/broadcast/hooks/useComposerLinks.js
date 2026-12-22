"use client";

import { useMemo, useState } from "react";

import {
  buttonLinkBubbles,
  chooseButtonLink,
} from "@/lib/whatsapp/linkButton";

import { LINK_DRAFT_ID, MAX_TRACKED_LINKS } from "../lib/constants";
import {
  isSameTrackedLink,
  makeTrackedLinkFromLibrary,
  sanitizeTrackedKey,
} from "../lib/helpers";
import {
  normalizeTrackedLinks,
  trackedLinksAreValid,
} from "../lib/composer.helpers";
import useTrackedLinkLibrary from "./useTrackedLinkLibrary";
import useDeleteTrackedLink from "./useDeleteTrackedLink";

/*
 * Links rastreados da mensagem (ou do passo aberto): juntar, mudar e tirar,
 * a biblioteca dos já usados e a pré-visualização no telemóvel (botão no
 * WhatsApp, no texto no Teams).
 */
export default function useComposerLinks({
  orgId,
  content,
  editorRef,
  imageFiles,
  linksPanelOpen,
  onLibraryChanged,
}) {
  const {
    isWhatsapp,
    activeBody,
    composerTrackedLinks,
    setComposerTrackedLinks,
    linkButtonAllowed,
  } = content;

  const normalizedTrackedLinks = useMemo(
    () => normalizeTrackedLinks(composerTrackedLinks),
    [composerTrackedLinks],
  );

  const trackedLinksCount = normalizedTrackedLinks.length;
  const trackedLinksValid = trackedLinksAreValid(composerTrackedLinks);

  /*
   * Um só link por mensagem (MAX_TRACKED_LINKS): o painel desativa os
   * botões e estas funções não deixam passar do limite.
   */
  const trackedLinksFull = composerTrackedLinks.length >= MAX_TRACKED_LINKS;

  /*
   * Um link já usado entra na mensagem: no WhatsApp, como botão; fora
   * dele, logo no balão, onde estava o cursor.
   */
  function addTrackedLinkFromLibrary(item) {
    if (
      trackedLinksFull ||
      composerTrackedLinks.some((link) => isSameTrackedLink(link, item))
    ) {
      return;
    }

    const draft = makeTrackedLinkFromLibrary(item, composerTrackedLinks);

    if (linkButtonAllowed) {
      setComposerTrackedLinks((prev) => [...prev, { ...draft, button: true }]);
      return;
    }

    setComposerTrackedLinks((prev) => [...prev, draft]);

    /* O nome vai já: a lista de links só se atualiza no render seguinte. */
    editorRef.current?.insertToken?.(
      `link.${draft.key}`,
      `Link: ${draft.label}`,
    );
  }

  /*
   * #286: um link novo chega já com texto e endereço (do formulário do
   * painel) e segue o mesmo caminho de um link já usado: o nome curto é
   * criado a partir do texto e, fora do WhatsApp, o link entra logo no balão.
   * No WhatsApp passa a ser o botão.
   */
  function addTrackedLink({ label, destinationUrl }) {
    addTrackedLinkFromLibrary({ label, destinationUrl });
  }

  function updateTrackedLink(id, field, value) {
    setComposerTrackedLinks((prev) =>
      prev.map((link) => {
        if (link.id !== id) return link;

        if (field === "key") {
          return { ...link, key: sanitizeTrackedKey(value) };
        }

        return { ...link, [field]: value };
      }),
    );
  }

  function removeTrackedLink(id) {
    setComposerTrackedLinks((prev) => prev.filter((x) => x.id !== id));
  }

  /*
   * Eliminar um link da biblioteca (#189): deixa de contar para os links do
   * plano. Não se elimina se ainda for sair numa agendada ou numa corrente.
   */
  const deleteLibraryLink = useDeleteTrackedLink(orgId, {
    onDeleted: () => {
      trackedLinkLibrary.reload();
      onLibraryChanged();
    },
  });

  /* Nome do link a ser escrito no «Criar link», só para a pré-visualização. */
  const [linkDraftLabel, setLinkDraftLabel] = useState(null);

  /* Links já usados noutros envios, carregados quando o painel abre. */
  const trackedLinkLibrary = useTrackedLinkLibrary({
    orgId,
    enabled: linksPanelOpen,
  });

  /*
   * Pré-visualização do link, com as regras do envio (planLinkMessages):
   * o botão por baixo da mensagem, que aparece mesmo sem texto para se ver
   * logo (o envio é que fica à espera do texto). Com imagem ou num quiz, a
   * mensagem não leva o botão e o link segue num balão à parte. No Teams
   * não há botões: avisa que o link vai no fim do texto.
   */
  /*
   * O link que se está a escrever no «Criar link» entra na pré-visualização
   * como se já tivesse sido adicionado, para se ver o nome a aparecer no
   * botão (WhatsApp) ou no fim do texto (Teams). Não tem o x de tirar.
   */
  const previewTrackedLinks =
    linkDraftLabel && !trackedLinksFull
      ? [
          ...composerTrackedLinks,
          {
            id: LINK_DRAFT_ID,
            key: LINK_DRAFT_ID,
            label: linkDraftLabel,
            destinationUrl: "",
            button: linkButtonAllowed,
          },
        ]
      : composerTrackedLinks;
  const removableLinkId = (link) =>
    link.id === LINK_DRAFT_ID ? null : link.id;

  const buttonCanGo = linkButtonAllowed && imageFiles.length === 0;
  const buttonChoice = buttonCanGo
    ? chooseButtonLink(activeBody, previewTrackedLinks)
    : null;
  const allBubbles = buttonLinkBubbles(previewTrackedLinks);

  const linkPreview = {
    button: buttonChoice
      ? {
          id: buttonChoice.link.button
            ? removableLinkId(buttonChoice.link)
            : null,
          buttonText: buttonChoice.buttonText,
        }
      : null,
    bubbles: isWhatsapp
      ? allBubbles
          .filter((bubble) => bubble.link !== buttonChoice?.link)
          .map((bubble) => ({
            id: removableLinkId(bubble.link),
            key: bubble.link.id,
            buttonText: bubble.buttonText,
            text: bubble.text,
          }))
      : [],
    inTextLabels: isWhatsapp
      ? []
      : allBubbles.map((bubble) => String(bubble.link.label).trim()),
    /*
     * Sem botão (Teams, quiz), o link entra no texto como a pastilha
     * «Link: nome»: o que se está a escrever aparece já assim no balão.
     */
    draftChip:
      linkDraftLabel && !trackedLinksFull && !linkButtonAllowed
        ? linkDraftLabel
        : null,
  };

  return {
    normalizedTrackedLinks,
    trackedLinksCount,
    trackedLinksValid,
    addTrackedLink,
    addTrackedLinkFromLibrary,
    updateTrackedLink,
    removeTrackedLink,
    trackedLinkLibrary,
    deleteLibraryLink,
    setLinkDraftLabel,
    linkPreview,
  };
}
