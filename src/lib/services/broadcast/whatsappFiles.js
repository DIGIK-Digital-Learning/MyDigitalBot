import {
  WHATSAPP_FILE_NOT_SUPPORTED,
  whatsappUnsupportedFile,
} from "@/lib/uploads/broadcastMedia";
import { normalizeFiles } from "./shared";

/**
 * Vídeos e documentos não saem pelo WhatsApp (#338): o envio só leva imagens.
 * Antes ficavam de fora sem aviso; agora a mensagem é recusada.
 *
 * `messages` é uma mensagem `{ files }` ou uma lista — numa corrente, uma por
 * passo. Devolve o corpo da resposta 400 (com `step` numa corrente), ou null
 * se está tudo bem.
 */
export function whatsappFilesProblem(messages) {
  const list = Array.isArray(messages) ? messages : [messages];

  for (const [index, item] of list.entries()) {
    /* normalizeFiles descobre o tipo pelo nome quando o ficheiro não o traz. */
    const file = whatsappUnsupportedFile(
      normalizeFiles({ files: item?.files }),
    );
    if (!file) continue;

    return {
      error: `WhatsApp only supports images. Remove the file ${file.name}.`,
      code: WHATSAPP_FILE_NOT_SUPPORTED,
      file: file.name,
      ...(list.length > 1 ? { step: index + 1 } : {}),
    };
  }

  return null;
}
