/* Formulário das Definições: valores iniciais, conversão e validação. */

import { DEFAULT_THEME, getSafeTheme, isValidHexColor } from "@/lib/helpers/theme.helpers";

export const NAME_MAX_LENGTH = 150;

export const EMPTY_FORM = {
  name: "",
  default_phone_country_code: "+351",
  theme: { ...DEFAULT_THEME },
  teams_tenant_id: "",
  waba_id: "",
  waba_namespace: "",
};

/** Organização da API → valores do formulário. */
export function toForm(item) {
  return {
    name: item?.name ?? "",
    default_phone_country_code: item?.default_phone_country_code ?? "+351",
    theme: getSafeTheme(item?.theme),
    teams_tenant_id: item?.teams_tenant_id ?? "",
    waba_id: item?.waba_id ?? "",
    waba_namespace: item?.waba_namespace ?? "",
  };
}

/**
 * A chave do texto de erro (em `Settings.validation`), ou null se o
 * formulário pode ser gravado.
 */
export function validateSettingsForm(form) {
  if (!form.name.trim()) return "nameRequired";
  if (form.name.trim().length > NAME_MAX_LENGTH) return "nameTooLong";
  if (!isValidHexColor(form.theme.primary) || !isValidHexColor(form.theme.secondary)) {
    return "invalidColor";
  }
  return null;
}
