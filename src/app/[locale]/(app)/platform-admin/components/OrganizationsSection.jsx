import { USAGE_COLUMNS } from "../lib/platformAdmin.constants";
import styles from "../admin.module.css";
import OrganizationRow from "./OrganizationRow";

/* Pesquisa e tabela das organizações. */
export default function OrganizationsSection({ translation, admin }) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeading}>
        <h2>{translation("Admin.organizations.title")}</h2>
        <p>{translation("Admin.organizations.description")}</p>
      </div>

      <input
        type="search"
        className={styles.search}
        value={admin.query}
        onChange={(e) => admin.setQuery(e.target.value)}
        placeholder={translation("Admin.organizations.search")}
        aria-label={translation("Admin.organizations.search")}
      />

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{translation("Admin.organizations.name")}</th>
              <th>{translation("Admin.organizations.plan")}</th>
              <th>{translation("Admin.organizations.demo")}</th>
              {USAGE_COLUMNS.map(([usage]) => (
                <th key={usage}>{translation(`Admin.limits.${usage}`)}</th>
              ))}
              <th>{translation("Admin.organizations.sendsToday")}</th>
            </tr>
          </thead>
          <tbody>
            {admin.organizations.map((org) => (
              <OrganizationRow
                key={org.id}
                translation={translation}
                org={org}
                plans={admin.data.plans}
                admin={admin}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
