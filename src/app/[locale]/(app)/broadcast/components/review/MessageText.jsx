import { parseWhatsappFormat } from "@/lib/whatsapp/textFormat";

import { splitTokens, tokenName } from "../../lib/review.helpers";
import styles from "../../broadcast.module.css";

const TAGS = { bold: "strong", italic: "em", strike: "s" };

/* O texto como foi escrito: com a formatação e as tags, mas só para ler. */
export default function MessageText({ text, links, translation }) {
  function renderNodes(nodes) {
    return nodes.map((node, index) => {
      if (node.type === "mono") return <code key={index}>{node.value}</code>;

      if (node.type !== "text") {
        const Tag = TAGS[node.type];
        return <Tag key={index}>{renderNodes(node.children)}</Tag>;
      }

      return splitTokens(node.value).map((part, partIndex) =>
        part.token ? (
          <span key={`${index}-${partIndex}`} className={styles.tokenChip}>
            {tokenName(part.token, links, translation)}
          </span>
        ) : (
          part.text
        ),
      );
    });
  }

  return <p className={styles.reviewText}>{renderNodes(parseWhatsappFormat(text))}</p>;
}
