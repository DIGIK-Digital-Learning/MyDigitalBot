"use client";

import { useState } from "react";

/*
 * Em que passo do envio se está. Um passo só se abre quando os anteriores
 * estão completos; voltar atrás nunca apaga nada, porque o que se escreveu e
 * escolheu vive nos hooks da página.
 */
export default function useSendSteps({
  typeChosen,
  messageReady,
  recipientsReady,
}) {
  const [step, setStep] = useState("type");

  const canOpen = {
    type: true,
    message: typeChosen,
    review: typeChosen && messageReady && recipientsReady,
  };

  return { step, canOpen, open: setStep };
}
