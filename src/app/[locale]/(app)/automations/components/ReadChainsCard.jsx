"use client";

import { Eye, ToggleLeft, ToggleRight } from "lucide-react";
import { useTranslations } from "next-intl";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../automations.module.css";

/* Cartão flutuante para ligar ou desligar as correntes de leitura. */
export default function ReadChainsCard({ enabled, saving, onToggle }) {
  const translation = useTranslations("Automations");
  const { can, lock } = usePermissions();

  return (
    <div className={styles.readChainFloatingCard}>
      <div className={styles.readChainFloatingIcon}>
        <Eye size={18} />
      </div>

      <div className={styles.readChainFloatingMain}>
        <div className={styles.readChainFloatingTitle}>
          {translation("readChains.title")}
        </div>

        <div className={styles.readChainFloatingText}>
          {translation("readChains.text")}
        </div>

        <div className={styles.readChainFloatingMeta}>
          {enabled
            ? translation("readChains.active")
            : translation("readChains.inactive")}
        </div>
      </div>

      <button
        type="button"
        className={`${styles.readChainFloatingToggle} ${
          enabled ? styles.readChainFloatingToggleOn : ""
        }`}
        onClick={onToggle}
        disabled={saving || !can(PERMISSIONS.SETTINGS_INTEGRATIONS)}
        title={
          enabled
            ? translation("readChains.disable")
            : translation("readChains.enable")
        }
        {...lock(PERMISSIONS.SETTINGS_INTEGRATIONS)}
      >
        {enabled ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}

        <span>
          {saving
            ? translation("readChains.saving")
            : enabled
              ? translation("readChains.on")
              : translation("readChains.off")}
        </span>
      </button>
    </div>
  );
}
