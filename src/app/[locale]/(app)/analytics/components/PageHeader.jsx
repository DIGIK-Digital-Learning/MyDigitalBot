import styles from "../analytics.module.css";

/*
 * Sem título nem descrição: só as ações da página, que não vão para o PDF
 * (data-html2canvas-ignore). Por isso o cabeçalho não é uma secção do PDF:
 * sairia com 0 px de altura.
 */
export default function PageHeader({ children }) {
  return (
    <header className={styles.header}>
      {children}
    </header>
  );
}
