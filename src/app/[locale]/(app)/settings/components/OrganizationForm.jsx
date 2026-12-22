"use client";

import phoneCountryCodes from "@/messages/phoneCountryCodes.json";
import {
  DEFAULT_THEME,
  isValidHexColor,
  normalizeHexForColorInput,
} from "@/lib/helpers/theme.helpers";

import { NAME_MAX_LENGTH } from "../lib/settingsForm";
import styles from "../settings.module.css";
import LogoUploader from "./LogoUploader";
import SettingsFormFooter from "./SettingsFormFooter";
import ThemePreview from "./ThemePreview";

const THEME_COLORS = ["primary", "secondary"];

/* Nome, indicativo por omissão, cores, logótipo e favicon. */
export default function OrganizationForm({ t, settings }) {
  const { form, saving, setField, setThemeColor } = settings;

  return (
    <form className={styles.form} onSubmit={settings.save}>
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <h2>{t("organization.title")}</h2>
          <p>{t("organization.description")}</p>
        </div>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            <span>{t("organization.name")}</span>
            <input
              value={form.name}
              onChange={(event) => setField("name", event.target.value)}
              maxLength={NAME_MAX_LENGTH}
              disabled={saving}
              required
            />
          </label>
          <label className={styles.field}>
            <span>{t("organization.defaultCountryCode")}</span>
            <select
              value={form.default_phone_country_code}
              onChange={(event) =>
                setField("default_phone_country_code", event.target.value)
              }
              disabled={saving}
            >
              {phoneCountryCodes.map((country) => (
                <option key={country.iso2} value={country.code}>
                  {country.name} ({country.code})
                </option>
              ))}
            </select>
            <small>{t("organization.defaultCountryCodeHelp")}</small>
          </label>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <h2>{t("appearance.title")}</h2>
          <p>{t("appearance.description")}</p>
        </div>

        <div className={styles.appearanceGrid}>
          <div className={styles.colorFields}>
            {THEME_COLORS.map((color) => (
              <label className={styles.field} key={color}>
                <span>{t(`appearance.${color}`)}</span>
                <div className={styles.colorControl}>
                  <input
                    type="color"
                    value={normalizeHexForColorInput(
                      form.theme[color],
                      DEFAULT_THEME[color],
                    )}
                    onChange={(event) => setThemeColor(color, event.target.value)}
                    disabled={saving}
                    aria-label={t(`appearance.${color}Picker`)}
                  />
                  <input
                    value={form.theme[color]}
                    onChange={(event) => setThemeColor(color, event.target.value)}
                    disabled={saving}
                    aria-invalid={!isValidHexColor(form.theme[color])}
                    maxLength={7}
                    spellCheck={false}
                  />
                </div>
              </label>
            ))}
          </div>
          <ThemePreview
            theme={form.theme}
            logoUrl={settings.logoUrl}
            orgName={form.name}
          />
        </div>

        <div className={styles.brandingUploads}>
          <div className={styles.logoBlock}>
            <h3>{t("logo.title")}</h3>
            <LogoUploader
              orgId={settings.orgId}
              logoUrl={settings.logoUrl}
              orgName={form.name}
              disabled={saving}
              onLogoChange={settings.handleLogoChange}
            />
          </div>
          <div className={styles.logoBlock}>
            <h3>{t("favicon.title")}</h3>
            <LogoUploader
              variant="favicon"
              orgId={settings.orgId}
              logoUrl={settings.faviconUrl}
              disabled={saving}
              onLogoChange={settings.handleFaviconChange}
            />
          </div>
        </div>
      </section>

      <SettingsFormFooter t={t} feedback={settings.feedback} saving={saving} />
    </form>
  );
}
