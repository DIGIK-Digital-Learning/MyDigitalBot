/**
 * Textos fixos que o bot manda aos colaboradores, em português e em inglês
 * (#241). O que o administrador escreve (perguntas, opções, feedback) não
 * passa por aqui: sai como foi escrito.
 *
 * `{name}` e `{keyword}` são preenchidos por `botText`; `{{certa}}` fica para
 * o preenchimento do feedback do quiz (lib/whatsapp/question.js).
 *
 * Este ficheiro não usa a base de dados nem variáveis de ambiente, por isso
 * também pode ser importado no browser (as sugestões nos campos vazios).
 */

import { DEFAULT_BOT_LOCALE } from "./botLanguage";

export const BOT_TEXTS = {
  pt: {
    /* Perguntas */
    quizCorrect: "Certo! ✅",
    quizIncorrect: "Não é essa. A resposta certa é: {{certa}}",
    surveyThanks: "Obrigado pela tua resposta!",
    questionExpired: "Esta pergunta já não aceita respostas.",
    expectedAnswer: "Resposta esperada:",

    /* Troca de assistente */
    switchKeyword: "assistentes",
    switchQuestion: "Com que assistente queres falar?",
    switchCurrent: "Agora estás com {name}.",
    switchListButton: "Ver assistentes",
    switchReplyWithNumber: "Responde com o número.",
    switchAlreadyActive: "Já estás a falar com {name}.",
    switchSwitched: "Agora estás a falar com {name}.",
    switchHowTo: 'Para trocar, escreve "{keyword}".',
    switchSingle: "Só tens um assistente atribuído.",
    switchSubmit: "Trocar",
    switchSubmitText: "Trocar de assistente",
    switchPersonalOnly:
      "A troca de assistente só está disponível na conversa privada com o bot.",

    /* Quem não está registado */
    whatsappNotRegistered:
      "Este número não se encontra registado, por favor fale com os administradores.",
    teamsNotRegistered:
      "Ainda não estás registado na MyDigitalBot.<br>Pede ao administrador da tua empresa para te adicionar com o email da tua conta Microsoft. Assim que o fizer, ficas ligado automaticamente.",
    teamsRegistered:
      "A tua conta está ligada à MyDigitalBot.<br>Já podes receber comunicações da tua empresa e falar com o teu assistente.",
    teamsRegisterPersonalOnly:
      "O registo só está disponível na conversa privada com o bot.",
    teamsOrgNotConnected:
      "A tua empresa ainda não está ligada à MyDigitalBot no Teams.<br>Pede ao administrador para a ligar na MyDigitalBot, em Definições > Integrações. Escreve --whoami para veres o ID da empresa de que ele vai precisar.",
    teamsOrgNotConnectedGroup:
      "A tua empresa ainda não está ligada à MyDigitalBot no Teams, por isso ainda não posso responder aqui.<br>Pede ao administrador para a ligar na MyDigitalBot, em Definições > Integrações.",

    /* Ligar a conta do Teams (#345). Cada erro diz o que fazer a seguir. */
    teamsConnected:
      "A tua conta está ligada. Já podes falar comigo.<br>Para veres o que podes fazer, escreve --help.",
    teamsReconnected:
      "A tua conta do Teams está ligada a {email}. Já podes falar comigo.",
    teamsActivityIncomplete:
      "O Teams não me enviou os dados de que preciso para ligar a tua conta.<br>Volta a tentar na conversa privada comigo. Se continuar, fala com o administrador da tua empresa.",
    teamsMessageUnreadable:
      "Não consegui ler a tua mensagem.<br>Volta a enviá-la na conversa privada comigo. Se continuar, fala com o administrador da tua empresa.",
    teamsConnectNotLinked:
      "A tua conta do Teams ainda não está ligada à MyDigitalBot.<br>Escreve --register para a ligares. Se não resultar, envia estes dados ao administrador da tua empresa:",
    teamsLinkedElsewhere:
      "Esta conta do Teams já está ligada a outra empresa na MyDigitalBot.<br>Pede ao administrador da tua empresa para corrigir a ligação.",
    teamsReconnectUsage:
      "Falta o email. Escreve --reconnect e o teu email, por exemplo: --reconnect nome@empresa.pt",
    teamsReconnectDuplicate:
      "Esse email está repetido na tua empresa.<br>Pede ao administrador para corrigir os repetidos e volta a tentar.",
    teamsReconnectNotFound:
      "Não encontrei {email} na tua empresa.<br>Confirma se o email está bem escrito. Se estiver, pede ao administrador para te adicionar.",
    teamsReconnectOtherOrg:
      "Essa conta não pertence à tua empresa.<br>Confirma o email ou pede ao administrador para corrigir a conta.",
    teamsReconnectNotAllowed:
      "Por segurança, só podes voltar a ligar a conta que já é tua.<br>Escreve --register para ligares a conta com o email da tua conta Microsoft. Se não resultar, fala com o administrador da tua empresa.",
    teamsInstallDone:
      "Olá! A nossa conversa está ligada.<br>Já podes receber comunicações da tua empresa e falar com o teu assistente.",
    teamsAddedToChannel:
      "Fui adicionado a este canal. Menciona-me (@MyDigitalBot) para falares comigo.",
    teamsAddedToChat:
      "Fui adicionado a este chat. Menciona-me (@MyDigitalBot) para falares comigo.",

    /* Comandos do Teams. Os nomes dos comandos não se traduzem. */
    teamsHelp:
      "--help: ver esta lista de comandos<br>--status: ver se o bot está a funcionar<br>--whoami: ver os teus dados de ligação ao Teams<br>--assistentes: trocar de assistente<br>--register: ligar a tua conta do Teams à MyDigitalBot<br>--reconnect e o teu email: voltar a ligar a tua conta",
    teamsStatus: "O bot está a funcionar.",
    teamsWelcome:
      "Bem-vindo à MyDigitalBot.<br>Para começares, escreve --register.<br>Para mais opções, escreve --help.",
    teamsUnknownCommand:
      "Não conheço o comando {command}.<br>Escreve --help para veres a lista.",
    teamsIdCompany: "ID da empresa (Tenant ID)",
    teamsIdUser: "ID da tua conta no Teams (From ID)",
    teamsIdMicrosoft: "ID da tua conta Microsoft (AAD Object ID)",
  },
  en: {
    quizCorrect: "Correct! ✅",
    quizIncorrect: "That's not it. The right answer is: {{certa}}",
    surveyThanks: "Thanks for your answer!",
    questionExpired: "This question no longer accepts answers.",
    expectedAnswer: "Expected answer:",

    switchKeyword: "assistants",
    switchQuestion: "Which assistant would you like to talk to?",
    switchCurrent: "You're currently with {name}.",
    switchListButton: "See assistants",
    switchReplyWithNumber: "Reply with the number.",
    switchAlreadyActive: "You're already talking to {name}.",
    switchSwitched: "You're now talking to {name}.",
    switchHowTo: 'To switch, type "{keyword}".',
    switchSingle: "You only have one assistant assigned.",
    switchSubmit: "Switch",
    switchSubmitText: "Switch assistant",
    switchPersonalOnly:
      "Switching assistants is only available in your private chat with the bot.",

    whatsappNotRegistered:
      "This number isn't registered. Please contact your administrators.",
    teamsNotRegistered:
      "You're not registered in MyDigitalBot yet.<br>Ask your company's administrator to add you with your Microsoft account email. As soon as they do, you'll be connected automatically.",
    teamsRegistered:
      "Your account is connected to MyDigitalBot.<br>You can now get messages from your company and talk to your assistant.",
    teamsRegisterPersonalOnly:
      "Registration is only available in your private chat with the bot.",
    teamsOrgNotConnected:
      "Your company isn't connected to MyDigitalBot on Teams yet.<br>Ask your administrator to connect it in MyDigitalBot, under Settings > Integrations. Type --whoami to see the company ID they will need.",
    teamsOrgNotConnectedGroup:
      "Your company isn't connected to MyDigitalBot on Teams yet, so I can't reply here.<br>Ask your administrator to connect it in MyDigitalBot, under Settings > Integrations.",

    teamsConnected:
      "Your account is connected. You can now talk to me.<br>To see what you can do, type --help.",
    teamsReconnected:
      "Your Teams account is connected to {email}. You can now talk to me.",
    teamsActivityIncomplete:
      "Teams didn't send me the details I need to connect your account.<br>Try again in your private chat with me. If it keeps happening, contact your company's administrator.",
    teamsMessageUnreadable:
      "I couldn't read your message.<br>Send it again in your private chat with me. If it keeps happening, contact your company's administrator.",
    teamsConnectNotLinked:
      "Your Teams account isn't connected to MyDigitalBot yet.<br>Type --register to connect it. If that doesn't work, send these details to your company's administrator:",
    teamsLinkedElsewhere:
      "This Teams account is already connected to another company in MyDigitalBot.<br>Ask your company's administrator to correct it.",
    teamsReconnectUsage:
      "The email is missing. Type --reconnect and your email, for example: --reconnect name@company.com",
    teamsReconnectDuplicate:
      "That email appears more than once in your company.<br>Ask your administrator to fix the duplicates and try again.",
    teamsReconnectNotFound:
      "I couldn't find {email} in your company.<br>Check that the email is spelled correctly. If it is, ask your administrator to add you.",
    teamsReconnectOtherOrg:
      "That account doesn't belong to your company.<br>Check the email or ask your administrator to correct the account.",
    teamsReconnectNotAllowed:
      "For security, you can only reconnect the account that is already yours.<br>Type --register to connect the account with your Microsoft account email. If that doesn't work, contact your company's administrator.",
    teamsInstallDone:
      "Hi! Our chat is connected.<br>You can now get messages from your company and talk to your assistant.",
    teamsAddedToChannel:
      "I've been added to this channel. Mention me (@MyDigitalBot) to talk to me.",
    teamsAddedToChat:
      "I've been added to this chat. Mention me (@MyDigitalBot) to talk to me.",

    teamsHelp:
      "--help: see this list of commands<br>--status: check that the bot is working<br>--whoami: see your Teams connection details<br>--assistants: switch assistant<br>--register: connect your Teams account to MyDigitalBot<br>--reconnect and your email: reconnect your account",
    teamsStatus: "The bot is working.",
    teamsWelcome:
      "Welcome to MyDigitalBot.<br>To get started, type --register.<br>For more options, type --help.",
    teamsUnknownCommand:
      "I don't know the command {command}.<br>Type --help to see the list.",
    teamsIdCompany: "Company ID (Tenant ID)",
    teamsIdUser: "Your Teams account ID (From ID)",
    teamsIdMicrosoft: "Your Microsoft account ID (AAD Object ID)",
  },
};

/**
 * Texto `key` na língua `locale` (português se a língua ou o texto não
 * existirem), com `{name}`, `{keyword}`… preenchidos a partir de `values`.
 */
export function botText(locale, key, values = {}) {
  const table = BOT_TEXTS[locale] || BOT_TEXTS[DEFAULT_BOT_LOCALE];
  const text = table[key] ?? BOT_TEXTS[DEFAULT_BOT_LOCALE][key];

  if (text === undefined) {
    throw new Error(`Unknown bot text: ${key}`);
  }

  return text.replace(/(?<!\{)\{(\w+)\}(?!\})/g, (match, name) =>
    values[name] == null ? match : String(values[name]),
  );
}
