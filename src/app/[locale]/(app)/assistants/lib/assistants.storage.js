import { resolveAssistantFileType } from "@/lib/uploads/assistantFiles";

export const STORAGE_BUCKET = "assistant-uploads";

/*
 * Envia os ficheiros escolhidos para o Storage antes de existirem na BD
 * (exceção da convenção: upload feito pelo cliente Supabase do browser, que
 * quem chama passa). Lança um erro com `code` "fileType" ou "upload"; quem
 * chama traduz a mensagem.
 */
export async function stageAssistantFiles(supabase, { orgId, assistantId, files }) {
  const basePath = `${orgId}/${assistantId}/${Date.now()}`;
  const uploaded = [];

  /* Valida todos antes de subir o primeiro, para não ficar meio envio. */
  if (files.some((f) => !resolveAssistantFileType(f))) {
    throw Object.assign(new Error("fileType"), { code: "fileType" });
  }

  for (const f of files) {
    const contentType = resolveAssistantFileType(f);
    const path = `${basePath}-${f.name}`;

    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, f, {
        upsert: true,
        contentType,
      });

    if (error) {
      throw Object.assign(new Error("upload"), {
        code: "upload",
        detail: error.message,
      });
    }

    uploaded.push({
      bucket: STORAGE_BUCKET,
      path,
      name: f.name,
      size: f.size,
      type: f.type,
    });
  }

  return uploaded;
}
