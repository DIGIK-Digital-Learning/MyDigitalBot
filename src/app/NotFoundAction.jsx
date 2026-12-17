"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// Conteúdo da página 404. O not-found da raiz entra na árvore de todas as
// páginas: ler headers()/cookies() no servidor tornava o site inteiro dinâmico.
// Por isso a língua (/en/... em inglês, #243) e a sessão decidem-se no browser.
// Começa em português e ajusta depois de montar.
const TEXTS = {
  pt: {
    title: "Página não encontrada",
    message: "A página que procura não existe ou foi movida.",
    buttonUsers: "Ir para Colaboradores",
    buttonLogin: "Ir para Login",
  },
  en: {
    title: "Page not found",
    message: "The page you're looking for doesn't exist or has been moved.",
    buttonUsers: "Go to Collaborators",
    buttonLogin: "Go to Login",
  },
};

export default function NotFoundContent({ styles }) {
  const [state, setState] = useState({ locale: "pt", isAuthed: false });

  useEffect(() => {
    const first = window.location.pathname.split("/").filter(Boolean)[0];
    const locale = /^(pt|en)$/i.test(first ?? "") ? first.toLowerCase() : "pt";
    document.documentElement.lang = locale;

    // Mesmo critério de antes: há sessão se existirem estes cookies.
    const cookieNames = document.cookie
      .split(";")
      .map((part) => part.split("=")[0].trim());
    const isAuthed =
      cookieNames.includes("sb-access-token") ||
      cookieNames.includes("sb:token");

    setState({ locale, isAuthed });
  }, []);

  const t = TEXTS[state.locale];
  const href = `/${state.locale}${state.isAuthed ? "/dashboard" : "/login"}`;

  return (
    <section className={styles.card}>
      <h2 className={styles.title}>{t.title}</h2>
      <p className={styles.message} style={{ marginBottom: "0.75rem" }}>
        {t.message}
      </p>
      <div style={{ display: "flex", gap: "0.5rem", justifyContent: "center" }}>
        <Link href={href} className={styles.btnPrimary}>
          {state.isAuthed ? t.buttonUsers : t.buttonLogin}
        </Link>
      </div>
    </section>
  );
}
