"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchReadChainsEnabled } from "../lib/broadcast.api";
import { makeChainStep } from "../lib/helpers";
import {
  clampChainDelay,
  copyChainStep,
  mergeDelayPart,
} from "../lib/chainSteps.helpers";

/*
 * Sequência (corrente de leitura): os passos, o passo aberto e o tempo de
 * espera de cada um. Só existe na mensagem livre, e só para as organizações
 * com a funcionalidade ligada.
 */
export default function useChainSteps({ orgId, composeMode, chainStepsLimit }) {
  const [readChainsFeatureEnabled, setReadChainsFeatureEnabled] =
    useState(false);
  const [chainMode, setChainMode] = useState(false);
  const [activeChainStepIndex, setActiveChainStepIndex] = useState(0);
  const [chainSteps, setChainSteps] = useState(() => [
    makeChainStep(),
    makeChainStep(),
  ]);

  const activeChainStep = chainSteps[activeChainStepIndex] || chainSteps[0];

  useEffect(() => {
    if (!orgId) return;

    let alive = true;

    (async () => {
      try {
        const enabled = await fetchReadChainsEnabled(orgId);

        if (!alive) return;

        setReadChainsFeatureEnabled(enabled);
      } catch (err) {
        console.warn("[Broadcast] read chain feature load error:", err);

        if (!alive) return;

        setReadChainsFeatureEnabled(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [orgId]);

  /*
   * A corrente só existe na mensagem livre, no WhatsApp e no Teams. Sair
   * dela (mudar de tipo de mensagem) desliga-a, senão o envio seguia pela
   * corrente.
   */
  useEffect(() => {
    if (chainMode && composeMode !== "blank") {
      setChainMode(false);
    }
  }, [chainMode, composeMode]);

  const updateActiveChainStep = useCallback(
    (patchOrUpdater) => {
      setChainSteps((prev) =>
        prev.map((step, index) => {
          if (index !== activeChainStepIndex) return step;

          const patch =
            typeof patchOrUpdater === "function"
              ? patchOrUpdater(step)
              : patchOrUpdater;

          return {
            ...step,
            ...patch,
          };
        }),
      );
    },
    [activeChainStepIndex],
  );

  function addChainStep() {
    setChainSteps((prev) => {
      if (prev.length >= chainStepsLimit) return prev;

      const next = [...prev, makeChainStep()];
      setActiveChainStepIndex(next.length - 1);

      return next;
    });
  }

  function duplicateChainStep() {
    setChainSteps((prev) => {
      if (prev.length >= chainStepsLimit) return prev;

      const copy = copyChainStep(prev[activeChainStepIndex] || makeChainStep());

      const next = [
        ...prev.slice(0, activeChainStepIndex + 1),
        copy,
        ...prev.slice(activeChainStepIndex + 1),
      ];

      setActiveChainStepIndex(activeChainStepIndex + 1);

      return next;
    });
  }

  function removeChainStep(indexToRemove) {
    setChainSteps((prev) => {
      if (prev.length <= 2) return prev;

      const next = prev.filter((_, index) => index !== indexToRemove);

      setActiveChainStepIndex((current) =>
        Math.min(
          current >= indexToRemove ? current - 1 : current,
          next.length - 1,
        ),
      );

      return next;
    });
  }

  function updateChainStepKind(indexToUpdate, kind) {
    setChainSteps((prev) =>
      prev.map((step, index) =>
        index === indexToUpdate ? { ...step, kind } : step,
      ),
    );
  }

  function updateChainStepDelay(indexToUpdate, value) {
    const delay = clampChainDelay(value);

    setChainSteps((prev) =>
      prev.map((step, index) => {
        if (index !== indexToUpdate) return step;

        return {
          ...step,
          delayAfterPreviousReadMinutes: index === 0 ? 0 : delay,
        };
      }),
    );
  }

  function updateChainStepDelayPart(indexToUpdate, part, value) {
    if (indexToUpdate === 0) return;

    const currentStep = chainSteps[indexToUpdate] || {};
    const currentDelay = Number(currentStep.delayAfterPreviousReadMinutes || 0);

    updateChainStepDelay(
      indexToUpdate,
      mergeDelayPart(currentDelay, part, value),
    );
  }

  return {
    readChainsFeatureEnabled,
    chainMode,
    setChainMode,
    chainSteps,
    activeChainStepIndex,
    setActiveChainStepIndex,
    activeChainStep,
    updateActiveChainStep,
    addChainStep,
    duplicateChainStep,
    removeChainStep,
    updateChainStepKind,
    updateChainStepDelayPart,
  };
}
