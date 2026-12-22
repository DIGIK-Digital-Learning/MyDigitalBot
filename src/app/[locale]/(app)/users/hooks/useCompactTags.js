"use client";

import { useEffect, useState } from "react";

/* Quantas tags mostrar antes do «+n»: a coluna é estreita até 1400px. */
export default function useCompactTags() {
  const [compactTags, setCompactTags] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 1400px)");
    const update = () => setCompactTags(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return compactTags ? 2 : 6;
}
