import { useState } from "react";

import styles from "../../broadcast.module.css";

/* Nomes à vista; os restantes abrem-se em «e mais N». */
const MAX_NAMES = 4;

export default function RecipientNames({ names, translation }) {
  const [open, setOpen] = useState(false);
  const hidden = names.length - MAX_NAMES;
  const shown = open ? names : names.slice(0, MAX_NAMES);

  return (
    <>
      <span
        className={`${styles.reviewFactHint} ${open ? styles.reviewNamesOpen : ""}`}
        data-testid="review-names"
      >
        {shown.join(", ")}
      </span>

      {hidden > 0 ? (
        <button
          type="button"
          className={styles.reviewMoreBtn}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open
            ? translation("Broadcast.review.less")
            : translation("Broadcast.review.more", { count: hidden })}
        </button>
      ) : null}
    </>
  );
}
