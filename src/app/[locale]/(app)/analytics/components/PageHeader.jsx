"use client";

import { useTranslations } from "next-intl";

import SharedPageHeader from "@/app/components/PageHeader/PageHeader";

/* O nome da página e as ações, à direita. Não é uma secção do PDF. */
export default function PageHeader({ children }) {
  const t = useTranslations("Analytics");

  return (
    <SharedPageHeader title={t("title")} subtitle={t("description")}>
      {children}
    </SharedPageHeader>
  );
}
