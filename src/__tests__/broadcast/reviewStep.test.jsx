import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import MessagePreview from "@/app/[locale]/(app)/broadcast/components/review/MessagePreview";
import RecipientNames from "@/app/[locale]/(app)/broadcast/components/review/RecipientNames";
import { reviewMessages } from "@/app/[locale]/(app)/broadcast/lib/review.helpers";

vi.mock("next-intl", () => ({ useTranslations: () => (key) => key }));

const translation = (key, params) =>
  params ? `${key}:${Object.values(params).join(",")}` : key;

const LINK = {
  id: "1",
  key: "guia",
  label: "Guia",
  destinationUrl: "https://x.test/guia",
  button: true,
};
const IMAGE = { url: "https://x.test/a.png", name: "a.png", contentType: "image/png" };
const PDF = { url: "https://x.test/b.pdf", name: "b.pdf", contentType: "application/pdf" };

function review({ isWhatsapp = true, message = "Olá", files = [], links = [], ...type }) {
  return reviewMessages({
    messageType: type,
    chain: { chainMode: false },
    content: {
      isWhatsapp,
      composerMessage: message,
      composerFiles: files,
      composerTrackedLinks: links,
    },
  })[0];
}

const show = (item) =>
  render(<MessagePreview item={item} time="13:00" translation={translation} />);

describe("a mensagem no passo «Rever» (#353)", () => {
  it("no WhatsApp, o link vai no botão e vê-se para onde leva", () => {
    show(review({ links: [LINK] }));

    expect(screen.getByTestId("link-button-preview")).toHaveTextContent("Guia");
    expect(screen.getByText("Guia: https://x.test/guia")).toBeInTheDocument();
    /* Aqui só se vê: corrigir faz-se no passo da mensagem. */
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("com uma imagem, o link segue num balão à parte", () => {
    show(review({ files: [IMAGE], links: [LINK] }));

    expect(screen.getByAltText("a.png")).toBeInTheDocument();
    expect(screen.queryByTestId("link-button-preview")).toBeNull();
    expect(screen.getByTestId("link-bubble-preview")).toHaveTextContent("Guia");
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("no Teams, não há botão: o link vai no fim do texto", () => {
    show(review({ isWhatsapp: false, files: [PDF], links: [LINK] }));

    expect(screen.queryByTestId("link-button-preview")).toBeNull();
    expect(
      screen.getByText("Broadcast.composer.linkButtonInText:1,Guia"),
    ).toBeInTheDocument();
    expect(screen.getByText("b.pdf")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("num quiz mostra as opções e qual é a certa", () => {
    show(
      review({
        isQuizMode: true,
        quiz: {
          body: "2+2?",
          options: [
            { label: "Quatro", correct: true },
            { label: "Cinco", correct: false },
          ],
        },
      }),
    );

    expect(screen.getByText("2+2?")).toBeInTheDocument();
    expect(screen.getByText("Quatro")).toHaveTextContent("Broadcast.review.correct");
    expect(screen.getByText("Cinco")).not.toHaveTextContent("Broadcast.review.correct");
  });
});

describe("os nomes dos destinatários", () => {
  it("mostra quatro e abre os restantes", () => {
    render(
      <RecipientNames
        names={["Ana", "Bia", "Caio", "Duarte", "Eva", "Filipe"]}
        translation={translation}
      />,
    );
    const names = screen.getByTestId("review-names");
    expect(names).toHaveTextContent("Ana, Bia, Caio, Duarte");
    expect(names).not.toHaveTextContent("Eva");

    fireEvent.click(screen.getByRole("button", { name: "Broadcast.review.more:2" }));
    expect(names).toHaveTextContent("Eva, Filipe");

    fireEvent.click(screen.getByRole("button", { name: "Broadcast.review.less" }));
    expect(names).not.toHaveTextContent("Eva");
  });

  it("com poucas pessoas não há nada para abrir", () => {
    render(<RecipientNames names={["Ana"]} translation={translation} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
