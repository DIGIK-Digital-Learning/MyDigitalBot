"use client";

import { useEffect, useRef } from "react";

/**
 * Ref que acompanha sempre o valor mais recente. Serve para usar uma função
 * (ex.: o showAlert) dentro de um efeito sem a pôr nas dependências.
 */
export default function useLatestRef(value) {
  const ref = useRef(null);

  useEffect(() => {
    ref.current = value;
  }, [value]);

  return ref;
}
