import styles from "../admin.module.css";

/* Canais à espera de ligação (#301): o formulário do WhatsApp e o Teams. */
export default function ChannelConnections({ translation, org, busy, channels }) {
  const { whatsappDraft, setWhatsappDraft } = channels;

  return (
    <>
      {org.whatsappConnected === false ? (
        <>
          <span className={styles.badge}>
            {translation("Admin.organizations.whatsappPending")}
          </span>
          {whatsappDraft?.orgId === org.id ? (
            <form
              className={styles.whatsappForm}
              onSubmit={(event) => {
                event.preventDefault();
                channels.connectWhatsapp(org);
              }}
            >
              <input
                className={styles.input}
                value={whatsappDraft.channelId}
                placeholder={translation("Admin.organizations.whatsappChannel")}
                aria-label={translation("Admin.organizations.whatsappChannel")}
                onChange={(e) =>
                  setWhatsappDraft((draft) => ({
                    ...draft,
                    channelId: e.target.value,
                  }))
                }
              />
              <input
                className={styles.input}
                value={whatsappDraft.wabaId}
                inputMode="numeric"
                placeholder={translation("Admin.organizations.whatsappWaba")}
                aria-label={translation("Admin.organizations.whatsappWaba")}
                onChange={(e) =>
                  setWhatsappDraft((draft) => ({
                    ...draft,
                    wabaId: e.target.value,
                  }))
                }
              />
              <button
                type="submit"
                className={styles.linkButton}
                disabled={busy || !whatsappDraft.channelId.trim()}
              >
                {translation("Admin.organizations.whatsappSave")}
              </button>
              <button
                type="button"
                className={styles.linkButton}
                disabled={busy}
                onClick={() => setWhatsappDraft(null)}
              >
                {translation("Admin.organizations.whatsappCancel")}
              </button>
            </form>
          ) : (
            <button
              type="button"
              className={styles.linkButton}
              disabled={busy}
              onClick={() =>
                setWhatsappDraft({
                  orgId: org.id,
                  channelId: "",
                  wabaId: "",
                })
              }
            >
              {translation("Admin.organizations.whatsappConnect")}
            </button>
          )}
        </>
      ) : null}
      {org.teamsConnected === false ? (
        <>
          <span
            className={styles.badge}
            title={
              org.teamsTenantMissing
                ? translation("Admin.organizations.teamsTenantHint")
                : undefined
            }
          >
            {translation(
              org.teamsTenantMissing
                ? "Admin.organizations.teamsTenantMissing"
                : "Admin.organizations.teamsPending",
            )}
          </span>
          {/* Sem o Tenant ID não se liga (#344); já ativo, só falta ele. */}
          {org.teamsTenantMissing && !org.teamsDisabled ? null : (
            <button
              type="button"
              className={styles.linkButton}
              disabled={busy || org.teamsTenantMissing}
              title={
                org.teamsTenantMissing
                  ? translation("Admin.organizations.teamsTenantHint")
                  : undefined
              }
              onClick={() => channels.connectTeams(org)}
            >
              {translation("Admin.organizations.teamsConnect")}
            </button>
          )}
        </>
      ) : null}
    </>
  );
}
