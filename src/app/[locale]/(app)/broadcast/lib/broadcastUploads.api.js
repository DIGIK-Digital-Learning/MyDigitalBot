/*
 * Upload dos anexos da mensagem para o armazenamento do Supabase, direto do
 * browser. As regras de tipo e tamanho ficam em quem chama.
 */

import {
  BROADCAST_MEDIA_BUCKET,
  buildBroadcastMediaKey,
} from "@/lib/uploads/broadcastMedia";
import { createClient } from "@/utils/supabase/client";

export async function uploadBroadcastFiles(orgId, files, contentTypeOf) {
  /* No browser, o createBrowserClient devolve sempre o mesmo cliente. */
  const supabase = createClient();
  const bucket = BROADCAST_MEDIA_BUCKET;
  const uploaded = [];

  for (const file of files) {
    const key = buildBroadcastMediaKey(orgId, file.name);
    const ct = contentTypeOf(file);

    const { error: upErr } = await supabase.storage
      .from(bucket)
      .upload(key, file, { upsert: false, contentType: ct });

    if (upErr) {
      console.error("Supabase upload error:", upErr);
      /* Os que já subiram não entram na mensagem: quem chama liberta-os. */
      throw Object.assign(upErr, { uploaded });
    }

    const { data: pub } = supabase.storage.from(bucket).getPublicUrl(key);

    if (pub?.publicUrl) {
      uploaded.push({
        url: pub.publicUrl,
        name: file.name || "file",
        contentType: ct,
        size: file.size,
      });
    }
  }

  return uploaded;
}
