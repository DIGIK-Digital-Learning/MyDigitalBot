"use client";

import { useEffect, useRef, useState } from "react";

/* Largura e altura de um elemento, atualizadas quando ele muda de tamanho. */
export default function useElementSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const update = () =>
      setSize({ width: element.clientWidth, height: element.clientHeight });
    update();

    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, size];
}
