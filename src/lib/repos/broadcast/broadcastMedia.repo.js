const PAGE_SIZE = 1000;

// Agendamentos e cadeias que ainda vão enviar: os ficheiros que referem não
// podem ser apagados.
const PENDING_BROADCAST_STATUSES = ["queued", "processing"];
const PENDING_CHAIN_STATUSES = ["scheduled", "processing", "active"];

/**
 * Ficheiros de uma pasta do Storage, do mais recente para o mais antigo.
 * As subpastas e o marcador de pasta vazia ficam de fora.
 */
export async function listStorageFolder(admin, bucket, folder) {
  const files = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await admin.storage.from(bucket).list(folder, {
      limit: PAGE_SIZE,
      offset,
      sortBy: { column: "created_at", order: "desc" },
    });

    if (error) throw error;

    const page = data || [];

    files.push(
      ...page.filter(
        (item) => item.id && item.name !== ".emptyFolderPlaceholder",
      ),
    );

    if (page.length < PAGE_SIZE) break;
  }

  return files;
}

/* Com { download: "<nome>" } o Storage responde como anexo com esse nome. */
export function getStoragePublicUrl(admin, bucket, path, options) {
  return (
    admin.storage.from(bucket).getPublicUrl(path, options)?.data?.publicUrl ||
    null
  );
}

export async function removeStorageObject(admin, bucket, path) {
  const { error } = await admin.storage.from(bucket).remove([path]);

  if (error) throw error;
}

/*
 * Mensagens à espera que o contacto toque no template de abertura. Há uma linha
 * por contacto, por isso lê-se por páginas até ao fim. Depois de expirar, a
 * mensagem já não sai e o ficheiro fica livre.
 */
async function getWaitingOutreach(admin, orgId) {
  const rows = [];
  const now = new Date().toISOString();

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await admin
      .from("pending_outreach")
      .select("id, payload")
      .eq("org_id", orgId)
      .eq("status", "pending")
      .gt("expires_at", now)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw error;

    const page = data || [];
    rows.push(...page);

    if (page.length < PAGE_SIZE) return rows;
  }
}

/** Espaço ocupado pelos ficheiros da organização e o limite, em bytes. */
export async function getMediaUsageRow(admin, orgId) {
  const { data, error } = await admin.rpc("broadcast_media_usage", {
    p_org_id: orgId,
  });

  if (error) throw error;
  return data?.[0] ?? null;
}

/** Ficheiro acabado de carregar por esta pessoa e que nenhuma mensagem usa. */
export async function isMediaReleasable(admin, { orgId, path, userId }) {
  const { data, error } = await admin.rpc("broadcast_media_releasable", {
    p_org_id: orgId,
    p_path: path,
    p_user_id: userId,
  });

  if (error) throw error;
  return data === true;
}

/**
 * Mensagens agendadas por enviar (da mais próxima para a mais distante),
 * passos das cadeias ainda ativas e mensagens à espera do toque no template,
 * com o payload onde ficam os URLs dos ficheiros.
 */
export async function getPendingMessageRefs(admin, orgId) {
  const { data: broadcasts, error: broadcastsError } = await admin
    .from("scheduled_broadcast")
    .select("id, payload")
    .eq("organization_id", orgId)
    .in("status", PENDING_BROADCAST_STATUSES)
    .order("scheduled_for", { ascending: true });

  if (broadcastsError) throw broadcastsError;

  const { data: chains, error: chainsError } = await admin
    .from("message_chain")
    .select("id")
    .eq("organization_id", orgId)
    .in("status", PENDING_CHAIN_STATUSES);

  if (chainsError) throw chainsError;

  let steps = [];
  const chainIds = (chains || []).map((chain) => chain.id);

  if (chainIds.length) {
    const { data, error } = await admin
      .from("message_chain_step")
      .select("chain_id, payload")
      .in("chain_id", chainIds);

    if (error) throw error;

    steps = data || [];
  }

  const waiting = await getWaitingOutreach(admin, orgId);

  return [
    ...(broadcasts || []).map((row) => ({
      kind: "scheduled",
      id: row.id,
      payload: row.payload,
    })),
    ...steps.map((row) => ({
      kind: "chain",
      id: row.chain_id,
      payload: row.payload,
    })),
    ...waiting.map((row) => ({
      kind: "waiting",
      id: row.id,
      payload: row.payload,
    })),
  ];
}
