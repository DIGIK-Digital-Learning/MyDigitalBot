"use client";

import { useState } from "react";

import {
  makeEmptyOpenQuestion,
  makeEmptyQuiz,
  makeEmptySurvey,
} from "@/lib/whatsapp/question";

/*
 * Tipo de mensagem: null mostra o menu de arranque, "blank" é a mensagem
 * livre, "quiz" e "survey" são perguntas com botões de resposta rápida (com
 * e sem resposta certa) e "question" é a pergunta aberta. A abertura da
 * janela vai automaticamente a quem está fora das 24 horas.
 */
export default function useMessageType() {
  const [composeMode, setComposeMode] = useState(null);
  const [quiz, setQuiz] = useState(() => makeEmptyQuiz());
  const [survey, setSurvey] = useState(() => makeEmptySurvey());
  const [openQuestion, setOpenQuestion] = useState(() =>
    makeEmptyOpenQuestion(),
  );

  return {
    composeMode,
    setComposeMode,
    quiz,
    setQuiz,
    survey,
    setSurvey,
    openQuestion,
    setOpenQuestion,
    /* Quiz, sondagem e pergunta aberta nos dois canais (#151). */
    showStartMenu: composeMode === null,
    isSurveyMode: composeMode === "survey",
    isQuizMode: composeMode === "quiz",
    isOpenQuestionMode: composeMode === "question",
  };
}
