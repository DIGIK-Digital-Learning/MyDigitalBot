import PageHeader from "@/app/components/PageHeader/PageHeader";
import { Link } from "@/i18n/navigation";
import { Plus } from "lucide-react";
import styles from "../scheduled.module.css";

export default function ScheduledHeader({ translation }) {
  return (
    <PageHeader
      title={translation("Title")}
      subtitle={translation("Subtitle")}
    >
      <Link href="/broadcast" className={styles.primaryButton}>
        <Plus aria-hidden className={styles.buttonIcon} />
        <span>{translation("NewMessage")}</span>
      </Link>
    </PageHeader>
  );
}
