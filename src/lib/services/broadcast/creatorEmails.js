import { getAuthUsersInfo } from "@/lib/repos/organizations/organizationMembers.repo";

/*
 * Email de quem criou cada mensagem agendada ou sequência, para a lista não
 * mostrar o identificador da conta. Uma conta que já não existe fica de fora;
 * se a procura falhar, a lista abre na mesma, sem os emails.
 */
export async function creatorEmails(authUserIds, { deps = {} } = {}) {
  const lookup = deps.getAuthUsersInfo || getAuthUsersInfo;
  const ids = [...new Set(authUserIds.filter(Boolean))];
  if (ids.length === 0) return {};

  try {
    const accounts = await lookup(ids);
    return Object.fromEntries(
      ids
        .filter((id) => accounts?.[id]?.email)
        .map((id) => [id, accounts[id].email]),
    );
  } catch (err) {
    console.warn("[creatorEmails] lookup failed:", err?.message);
    return {};
  }
}
