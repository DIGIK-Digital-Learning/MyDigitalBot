"use client";

import { useEffect, useState } from "react";

/* Vista da lista (list | grid), guardada no browser. */
export default function usePersistedView() {
  const [view, setView] = useState(() => {
    if (typeof window === "undefined") return "list";
    return localStorage.getItem("usersView") || "list";
  });

  useEffect(() => {
    localStorage.setItem("usersView", view);
  }, [view]);

  return [view, setView];
}
