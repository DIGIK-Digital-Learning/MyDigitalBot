/*
 * Leitura das atividades que o Teams envia para o webhook. Só lê campos, não
 * fala com a base de dados.
 */

export function getTenantId(activity) {
  return (
    activity?.channelData?.tenant?.id ||
    activity?.conversation?.tenantId ||
    null
  );
}

export function getFromId(activity) {
  return activity?.from?.id || null;
}

export function getAadObjectId(activity) {
  return activity?.from?.aadObjectId || null;
}

export function getConversationType(activity) {
  return activity?.conversation?.conversationType || "personal";
}

/* Nome do chat de grupo, ou "Equipa · Canal" num canal (#164). */
export function getGroupName(activity) {
  const team = activity?.channelData?.team?.name || null;
  const channel = activity?.channelData?.channel?.name || null;

  if (team) return channel && channel !== team ? `${team} · ${channel}` : team;

  return activity?.conversation?.name || null;
}

/* Comando escrito com --, / ou ! no início, com o que vem a seguir. */
export function parseCommand(activity) {
  const message =
    typeof activity?.text === "string" ? activity.text.trim() : "";

  if (!message) {
    return {
      isCommand: false,
    };
  }

  const hasCommand = message.match(
    /^(--|\/|!)([a-z][\w-]*)(?:\s+(.+)|=(.+))?$/i,
  );

  if (!hasCommand) {
    return {
      isCommand: false,
    };
  }

  const name = hasCommand[2].toLowerCase();

  const argString = (hasCommand[3] ?? hasCommand[4] ?? "").trim();

  const args = argString ? argString.split(/\s+/) : [];

  return {
    isCommand: true,

    command: name,

    argString,

    args,
  };
}
