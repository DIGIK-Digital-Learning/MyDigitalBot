"use client";

import { useEffect, useRef, useState } from "react";

const MODAL_CLOSE_MS = 280;

/*
 * As três janelas da página: ver, editar uma agendada e editar uma mensagem
 * da sequência. Ao fechar, o conteúdo fica até acabar a animação.
 */
export default function useScheduledModals() {
  const [selectedItem, setSelectedItem] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  /* A mensagem da corrente a ser editada: { item, step }. */
  const [editingStep, setEditingStep] = useState(null);

  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isStepModalOpen, setIsStepModalOpen] = useState(false);

  const closeTimersRef = useRef({ view: null, edit: null, step: null });

  useEffect(() => {
    const timers = closeTimersRef.current;
    return () => {
      if (timers.view) clearTimeout(timers.view);
      if (timers.edit) clearTimeout(timers.edit);
    };
  }, []);

  function clearTimer(name) {
    if (closeTimersRef.current[name]) {
      clearTimeout(closeTimersRef.current[name]);
    }
  }

  function closeLater(name, clear) {
    clearTimer(name);
    closeTimersRef.current[name] = setTimeout(clear, MODAL_CLOSE_MS);
  }

  function openViewModal(item) {
    clearTimer("view");
    setSelectedItem(item);
    setIsViewModalOpen(true);
  }

  function closeViewModal() {
    setIsViewModalOpen(false);
    closeLater("view", () => setSelectedItem(null));
  }

  function openEditModal(item) {
    clearTimer("edit");
    setEditingItem(item);
    setIsEditModalOpen(true);
  }

  function closeEditModal() {
    setIsEditModalOpen(false);
    closeLater("edit", () => setEditingItem(null));
  }

  function openStepModal(item, step) {
    clearTimer("step");
    setEditingStep({ item, step });
    setIsStepModalOpen(true);
  }

  function closeStepModal() {
    setIsStepModalOpen(false);
    closeLater("step", () => setEditingStep(null));
  }

  /* Uma agendada eliminada sai logo das janelas abertas, sem animação. */
  function forgetItem(id) {
    if (selectedItem?.id === id) {
      setIsViewModalOpen(false);
      setSelectedItem(null);
    }

    if (editingItem?.id === id) {
      setIsEditModalOpen(false);
      setEditingItem(null);
    }
  }

  return {
    selectedItem,
    isViewModalOpen,
    openViewModal,
    closeViewModal,
    editingItem,
    isEditModalOpen,
    openEditModal,
    closeEditModal,
    editingStep,
    isStepModalOpen,
    openStepModal,
    closeStepModal,
    forgetItem,
  };
}
