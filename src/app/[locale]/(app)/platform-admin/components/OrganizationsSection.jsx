import styles from "../admin.module.css";
import OrganizationRow from "./OrganizationRow";

/* Pesquisa e lista das organizações. */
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

      <ul className={styles.orgList} aria-label={translation("Admin.organizations.title")}>
        {admin.organizations.map((org) => (
          <OrganizationRow
            key={org.id}
            translation={translation}
            org={org}
            plans={admin.data.plans}
            admin={admin}
          />
        ))}
      </ul>
    </section>
  );
}
