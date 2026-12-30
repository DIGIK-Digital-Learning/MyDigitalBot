"use client";

import { useState } from "react";

import {
  makeEmptyOpenQuestion,
  makeEmptyQuiz,
  makeEmptySurvey,
} from "@/lib/whatsapp/question";

/*
 * Tipo de mensagem: null enquanto não se escolhe nenhum, "blank" é a mensagem
 * livre, "quiz" e "survey" são perguntas com botões de resposta rápida (com
 * e sem resposta certa) e "question" é a pergunta aberta. A abertura da
 * janela vai automaticamente a quem está fora das 24 horas.
 *
 * O passo é à parte do tipo (#351): voltar ao primeiro passo mantém o tipo
 * escolhido, e com ele a mensagem, a sequência e os destinatários.
 */
export default function useMessageType() {
  const [composeMode, setComposeMode] = useState(null);
  const [showStartMenu, setShowStartMenu] = useState(true);
  const [quiz, setQuiz] = useState(() => makeEmptyQuiz());
  const [survey, setSurvey] = useState(() => makeEmptySurvey());
  const [openQuestion, setOpenQuestion] = useState(() =>
    makeEmptyOpenQuestion(),
  );

  function chooseType(type) {
    setComposeMode(type);
    setShowStartMenu(false);
  }

  return {
    composeMode,
    chooseType,
    openStartMenu: () => setShowStartMenu(true),
    /* Volta à mensagem sem mudar nada; só dá depois de escolher um tipo. */
    canOpenMessage: composeMode !== null,
    openMessage: () => setShowStartMenu(composeMode === null),
    quiz,
    setQuiz,
    survey,
    setSurvey,
    openQuestion,
    setOpenQuestion,
    /* Quiz, sondagem e pergunta aberta nos dois canais (#151). */
    showStartMenu,
    isSurveyMode: composeMode === "survey",
    isQuizMode: composeMode === "quiz",
    isOpenQuestionMode: composeMode === "question",
  };
}
