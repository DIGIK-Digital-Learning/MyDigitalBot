import styles from "./marketingShell.module.css";
import OrigemVisita from "./components/OrigemVisita/OrigemVisita";

/* A «Em construção» (MAINTENANCE_MODE) é tratada no proxy.js, antes de chegar aqui. */
export default function MarketingLayout({ children }) {
  return (
    <div className={styles.shell} data-marketing-shell>
      <OrigemVisita />
      {children}
    </div>
  );
}
