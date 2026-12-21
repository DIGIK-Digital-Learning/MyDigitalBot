"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../automations.module.css";

/*
 * Botão "Nova automação" com o menu que abre o formulário. Fica desativado
 * quando o plano está cheio (#186), com o limite no título.
 */
export default function CreateAutomationMenu({ full, limit, onCreate }) {
  const translation = useTranslations("Automations");
  const planTranslation = useTranslations("Plans.limits");
  const { can, lock } = usePermissions();

  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(e) {
      if (!menuRef.current?.contains(e.target)) {
        setOpen(false);
      }
    }

    function handleEsc(e) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  return (
    <div className={styles.createMenuWrap} ref={menuRef}>
      <button
        type="button"
        className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
        onClick={() => setOpen((v) => !v)}
        disabled={full || !can(PERMISSIONS.AUTOMATIONS_EDIT)}
        title={full ? planTranslation("automations", { limit }) : undefined}
        {...lock(PERMISSIONS.AUTOMATIONS_EDIT)}
      >
        <Plus size={16} />
        <span>{translation("newAutomation")}</span>
        <ChevronDown size={16} />
      </button>

      {open && (
        <div
          className={`${styles.createMenu} animateDropdownFadeDown`}
          role="menu"
        >
          <button
            type="button"
            className={styles.createMenuItem}
            onClick={() => {
              setOpen(false);
              onCreate();
            }}
          >
            <Plus size={16} />
            <span>{translation("createAutomation")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
