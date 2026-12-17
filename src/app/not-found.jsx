// app/not-found.jsx
import styles from "./[locale]/(auth)/login/login.module.css";
import { inter } from "./fonts/inter";
import NotFoundContent from "./NotFoundAction";

// Sem headers()/cookies() aqui: o not-found da raiz faz parte da árvore de
// todas as páginas, e usá-los tornava o site inteiro dinâmico. A língua
// (/en/... em inglês, #243) e a sessão decidem-se no browser (NotFoundContent).
export default function NotFound() {
  // O layout raiz só devolve children (o <html> está em [locale]/layout.js),
  // por isso esta página, que fica fora do [locale], traz o seu.
  return (
    <html lang="pt" className={inter.variable}>
      <body>
        <main className={styles.page}>
          <h1 className={styles.brand}>MyDigitalBot</h1>
          <NotFoundContent styles={styles} />
        </main>
      </body>
    </html>
  );
}
