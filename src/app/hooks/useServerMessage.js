"use client";

import { useCallback } from "react";
import { useLocale } from "next-intl";

import { translateServerMessage } from "@/lib/i18n/translateServerMessage";

/** Traduz para a língua escolhida uma frase que veio do servidor. */
export default function useServerMessage() {
  const locale = useLocale();

  return useCallback((text) => translateServerMessage(text, locale), [locale]);
}
