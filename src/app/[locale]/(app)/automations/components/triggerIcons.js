import { Bot, Clock3, Eye, MessageSquare, UserPlus } from "lucide-react";

/* Ícone de cada gatilho na tabela das regras; Bot para os desconhecidos. */
const TRIGGER_ICONS = {
  "user.created": UserPlus,
  "user.inactive": Clock3,
  "message.read": Eye,
  "message.unread": MessageSquare,
};

export function triggerIcon(triggerType) {
  return TRIGGER_ICONS[triggerType] || Bot;
}
