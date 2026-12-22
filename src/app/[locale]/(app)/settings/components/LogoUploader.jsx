"use client";

import { useTranslations } from "next-intl";
import useServerMessage from "@/app/hooks/useServerMessage";
import { useAlert } from "@/app/components/Alert/AlertProvider";
import {
  DEFAULT_LOGO_URL,
  getOrganizationFaviconUrl,
  getOrganizationLogoUrl,
} from "@/lib/helpers/organizationLogo.helpers";
import useBrandingUpload from "../hooks/useBrandingUpload";
import styles from "../settings.module.css";

/* Pré-visualização, escolher, enviar e repor o logótipo ou o favicon. */
export default function LogoUploader({
  orgId,
  logoUrl,
  orgName,
  disabled,
  onLogoChange,
  variant = "logo",
}) {
  const serverMessage = useServerMessage();
  const isFavicon = variant === "favicon";
  const t = useTranslations(isFavicon ? "Settings.favicon" : "Settings.logo");
  const previewUrl = isFavicon
    ? getOrganizationFaviconUrl(logoUrl) || "/favicon.ico"
    : getOrganizationLogoUrl(logoUrl);
  const isDefault = isFavicon ? !getOrganizationFaviconUrl(logoUrl) : previewUrl === DEFAULT_LOGO_URL;
  const showAlert = useAlert();
  const { file, objectUrl, busy, feedback, nonSquare, chooseFile, upload, reset } =
    useBrandingUpload({ variant, orgId, onLogoChange, t, showAlert });

  const isDisabled = disabled || busy;

  return (
    <div className={styles.logoUploader}>
      <div className={isFavicon ? `${styles.logoPreviewFrame} ${styles.faviconPreviewFrame}` : styles.logoPreviewFrame}>
        <img
          src={objectUrl || previewUrl}
          alt={isFavicon ? t("title") : orgName}
        />
      </div>

      <div className={styles.logoControls}>
        <label className={styles.fileLabel}>
          <span>{t("choose")}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={chooseFile}
            disabled={isDisabled}
          />
        </label>
        <p className={styles.helpText}>{t("help")}</p>

        {file && <p className={styles.selectedFile}>{file.name}</p>}
        {nonSquare && (
            <p className={styles.helpText} role="status">
              {t("nonSquareWarning")}
            </p>
          )}

        <div className={styles.inlineActions}>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={upload}
            disabled={isDisabled || !file}
          >
            {busy ? t("working") : t("upload")}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={reset}
            disabled={
              isDisabled || isDefault
            }
          >
            {t("reset")}
          </button>
        </div>

        {feedback && (
          <p
            className={
              feedback.tone === "success"
                ? styles.successMessage
                : styles.errorMessage
            }
            role="status"
          >
            {serverMessage(feedback.message)}
          </p>
        )}
      </div>
    </div>
  );
}
