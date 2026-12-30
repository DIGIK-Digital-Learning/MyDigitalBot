import { ArrowRight, Receipt } from "lucide-react";

import { Link } from "@/i18n/navigation";

import styles from "../admin.module.css";

/* Entrada para «Serviços e custos» (#362), no topo da Administração. */
export default function ServicesLink({ translation }) {
  return (
    <Link href="/platform-admin/services" className={styles.servicesLink}>
      <Receipt aria-hidden size={22} />
      <span>
        <strong>{translation("Admin.services.title")}</strong>
        <small>{translation("Admin.services.linkHint")}</small>
      </span>
      <ArrowRight aria-hidden size={18} />
    </Link>
  );
}
