import styles from "./PageHeader.module.css";

/*
 * O topo das páginas da app: o nome, uma frase a dizer para que serve e, à
 * direita, os botões ou os números da página (#343). O nome é o do menu ou
 * diz o mesmo por extenso.
 */
export default function PageHeader({ title, subtitle, children }) {
  return (
    <header className={styles.header}>
      <div className={styles.copy}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
      </div>
      {children}
    </header>
  );
}
