"use client";

import { useEffect, useState } from "react";

import {
  DEFAULT_VISIBLE_SECTIONS,
  SECTION_STORAGE_KEY,
} from "../lib/analytics.constants";

/* Secções que o utilizador quer ver, guardadas no localStorage. */
export default function useVisibleSections() {
  const [visibleSections, setVisibleSections] = useState(DEFAULT_VISIBLE_SECTIONS);
  const [sectionsLoaded, setSectionsLoaded] = useState(false);

  /**
   * Carrega do localStorage as secções que o utilizador quer ver.
   */
  useEffect(() => {
    try {
      const storedValue = window.localStorage.getItem(SECTION_STORAGE_KEY);
      if (storedValue) {
        setVisibleSections({
          ...DEFAULT_VISIBLE_SECTIONS,
          ...JSON.parse(storedValue),
        });
      }
    } catch (err) {
      console.error("[analytics] Failed to load section preferences:", err);
    } finally {
      setSectionsLoaded(true);
    }
  }, []);

  /**
   * Guarda no localStorage as secções visíveis.
   */
  useEffect(() => {
    if (!sectionsLoaded) return;
    try {
      window.localStorage.setItem(SECTION_STORAGE_KEY, JSON.stringify(visibleSections));
    } catch (err) {
      console.error("[analytics] Failed to save section preferences:", err);
    }
  }, [visibleSections, sectionsLoaded]);

  function toggleSection(key) {
    setVisibleSections((current) => ({ ...current, [key]: !current[key] }));
  }

  function resetSections() {
    setVisibleSections({ ...DEFAULT_VISIBLE_SECTIONS });
  }

  return {
    visibleSections,
    toggleSection,
    resetSections,
    hasHiddenSections: Object.values(visibleSections).some((value) => !value),
  };
}
