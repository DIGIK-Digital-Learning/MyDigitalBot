/*
 * Frases que o servidor devolve (erros, avisos e motivos de falha) e o texto
 * que cada língua mostra no ecrã.
 *
 * O servidor continua a escrever uma frase fixa: é ela que fica nos registos,
 * na base de dados (last_error) e nos testes. Quem a traduz é o ecrã, com
 * translateServerMessage. `from` são as frases do servidor; `{x}` vale por
 * qualquer texto e pode ser usado na tradução.
 *
 * `general` marca as regras largas ("Failed to load {x}"), do fim do ficheiro.
 * Só servem para o português: em inglês a frase original já está na língua
 * certa, e a regra podia apanhar um texto que o ecrã já traduziu.
 *
 * A ordem conta: ganha a primeira que servir. As específicas vêm antes das
 * gerais, no fim do ficheiro.
 *
 * Frase nova num service ou numa route? Junta-a aqui. O teste
 * src/__tests__/i18n/serverMessages.test.js falha se faltar.
 */
export const SERVER_MESSAGES = [
  /* ---------- Envio por WhatsApp ---------- */
  {
    from: [
      "Some messages are waiting for the opening template's Quick Reply. They will be delivered after the contact taps its button.",
    ],
    pt: "Quem não falou com o bot nas últimas 24 horas recebeu primeiro a mensagem de abertura. A tua mensagem é entregue quando a pessoa tocar no botão.",
    en: "Anyone who hasn't messaged the bot in the last 24 hours got the opening message first. Your message is delivered once they tap its button.",
  },
  {
    from: [
      "An opening template is already waiting for the contact's Quick Reply, so no duplicate was sent.",
    ],
    pt: "A pessoa já tem uma mensagem de abertura à espera de resposta, por isso não foi enviada outra.",
    en: "The contact already has an opening message waiting for a reply, so another one wasn't sent.",
  },
  {
    from: [
      "Some recipients had a closed WhatsApp window. The fallback template was sent and the chain step is waiting for their reply.",
      "The chain step is waiting for the opening template's Quick Reply.",
    ],
    pt: "Quem não falou com o bot nas últimas 24 horas recebeu primeiro a mensagem de abertura. A sequência começa quando a pessoa tocar no botão.",
    en: "Anyone who hasn't messaged the bot in the last 24 hours got the opening message first. The sequence starts once they tap its button.",
  },
  {
    from: [
      "Missing BIRD_OPENING_TEMPLATE_PROJECT_ID: the WhatsApp opening template is not configured",
    ],
    pt: "A mensagem de abertura do WhatsApp não está configurada (BIRD_OPENING_TEMPLATE_PROJECT_ID). Contacta o suporte.",
    en: "The WhatsApp opening message isn't set up (BIRD_OPENING_TEMPLATE_PROJECT_ID). Contact support.",
  },
  {
    from: [
      "Missing Bird config (WORKSPACE_ID, channel_id, BIRD_API_KEY)",
      "Missing BIRD_API_KEY",
      "Missing BIRD_API_KEY env variable",
      "Missing WORKSPACE_ID",
      "Missing WORKSPACE_ID env variable",
      "Missing MessageBird/Bird channelId",
      "Organization is missing a valid Bird channel configuration",
      "Organization {id} does not have a channel_id configured",
      "Organização não tem channel_id",
    ],
    pt: "A ligação ao WhatsApp não está configurada. Contacta o suporte.",
    en: "The WhatsApp connection isn't set up. Contact support.",
  },
  {
    from: ["WhatsApp broadcast failed for all recipients.", "WhatsApp broadcast failed"],
    pt: "O envio por WhatsApp falhou para todos os destinatários.",
    en: "The WhatsApp message failed for all recipients.",
  },
  {
    from: ["Failed to process WhatsApp broadcast"],
    pt: "Não foi possível enviar a mensagem por WhatsApp.",
    en: "Couldn't send the WhatsApp message.",
  },
  {
    from: ["Failed to call Bird API", "Bird interactions request failed"],
    pt: "O WhatsApp não respondeu. Tenta outra vez.",
    en: "WhatsApp didn't respond. Try again.",
  },
  {
    from: [
      "No WhatsApp identity available. Need phone_number, whatsapp_bsuid, or bird_contact_id",
      "User has no WhatsApp destination",
      "Missing MessageBird/Bird contactId",
    ],
    pt: "A pessoa não tem número de WhatsApp.",
    en: "This person has no WhatsApp number.",
  },
  {
    from: ["WhatsApp is not connected for this organization yet"],
    pt: "O WhatsApp ainda não está ligado nesta organização.",
    en: "WhatsApp isn't connected for this organisation yet.",
  },
  {
    from: ["The opening message body cannot be empty", "body is required"],
    pt: "A mensagem de abertura não pode ficar vazia.",
    en: "The opening message can't be empty.",
  },
  {
    from: ["The opening message body must have at most {max} characters"],
    pt: "A mensagem de abertura pode ter até {max} caracteres.",
    en: "The opening message can have up to {max} characters.",
  },
  {
    from: ["Uma pergunta não pode ser apenas uma abertura."],
    pt: "Uma pergunta não pode ser apenas uma abertura.",
    en: "A question can't be just an opening message.",
  },

  /* ---------- Envio por Teams ---------- */
  {
    from: ["Teams broadcast failed for all recipients.", "Teams group broadcast failed."],
    pt: "O envio por Teams falhou para todos os destinatários.",
    en: "The Teams message failed for all recipients.",
  },
  {
    from: ["Failed to send Teams broadcast", "Failed to send Teams group broadcast"],
    pt: "Não foi possível enviar a mensagem por Teams.",
    en: "Couldn't send the Teams message.",
  },
  {
    from: ["No Teams installation found for this user (personal)."],
    pt: "A pessoa ainda não abriu o bot no Teams.",
    en: "This person hasn't opened the bot in Teams yet.",
  },
  {
    from: ["Teams is not available for this organization yet"],
    pt: "O Teams ainda não está ligado nesta organização.",
    en: "Teams isn't connected for this organisation yet.",
  },
  {
    from: ["The Microsoft Teams Tenant ID is missing for this organization"],
    pt: "Falta o Tenant ID do Microsoft Teams. Preenche-o em Definições > Integrações.",
    en: "The Microsoft Teams Tenant ID is missing. Fill it in under Settings > Integrations.",
  },
  {
    from: [
      "The bot is no longer in this group",
      "The bot is no longer in this group.",
    ],
    pt: "O bot já não está neste grupo.",
    en: "The bot is no longer in this group.",
  },
  {
    from: [
      "Endereço do serviço Teams não autorizado.",
      "Untrusted Teams service URL.",
      "Untrusted or missing Teams conversation",
      "Missing serviceUrl/conversationId",
    ],
    pt: "A ligação ao Teams desta conversa não é válida.",
    en: "This conversation's Teams connection isn't valid.",
  },
  {
    from: ["Teams answered {status}.", "Teams members request failed ({status})"],
    pt: "O Teams recusou o pedido (código {status}).",
    en: "Teams refused the request (code {status}).",
  },
  {
    from: [
      "Missing BOT_APP_ID",
      "Missing BOT_APP_ID or BOT_APP_PASSWORD",
      "Unable to get bot token",
    ],
    pt: "A ligação ao Teams não está configurada. Contacta o suporte.",
    en: "The Teams connection isn't set up. Contact support.",
  },
  {
    from: ["Could not read the group members from Teams"],
    pt: "Não foi possível ler os membros do grupo no Teams.",
    en: "Couldn't read the group's members from Teams.",
  },
  {
    from: ["Tracked links are not available for groups"],
    pt: "Os links rastreados não estão disponíveis para grupos.",
    en: "Tracked links aren't available for groups.",
  },
  {
    from: ["Questions are not available for groups"],
    pt: "As perguntas não estão disponíveis para grupos.",
    en: "Questions aren't available for groups.",
  },
  {
    from: ["No groups selected", "Missing orgId or groupIds"],
    pt: "Escolhe pelo menos um grupo.",
    en: "Choose at least one group.",
  },

  /* ---------- Destinatários e conteúdo ---------- */
  {
    from: [
      "No valid recipients selected",
      "At least one recipient is required",
      "At least one recipient is required.",
      "At least one recipient with userId is required.",
      "Missing recipients",
      "Missing orgId or userIds",
      "orgId e recipients são precisos",
      "Scheduled read chain has no recipients",
      "Recipient userId is required",
    ],
    pt: "Escolhe pelo menos um destinatário.",
    en: "Choose at least one recipient.",
  },
  {
    from: [
      "For security, broadcast recipients must be selected users, not raw phone numbers.",
    ],
    pt: "Por segurança, os destinatários têm de ser pessoas da lista, e não números soltos.",
    en: "For security, recipients must be people from the list, not typed phone numbers.",
  },
  {
    from: ["Recipient does not belong to this organization"],
    pt: "O destinatário não pertence a esta organização.",
    en: "The recipient doesn't belong to this organisation.",
  },
  {
    from: ["Unknown recipient"],
    pt: "Destinatário desconhecido",
    en: "Unknown recipient",
  },
  {
    from: [
      "Missing message/images",
      "Message or files must be provided",
      "Message is required",
    ],
    pt: "Escreve uma mensagem ou junta um ficheiro.",
    en: "Write a message or add a file.",
  },
  {
    from: ["WhatsApp only supports images. Remove the file {name}."],
    pt: "No WhatsApp só podes enviar imagens. Retira o ficheiro {name}.",
    en: "On WhatsApp you can only send images. Remove the file {name}.",
  },
  {
    from: ["Unknown error", "Unknown send error."],
    pt: "Erro desconhecido.",
    en: "Unknown error.",
  },
  {
    from: ["Send failed with status {status}."],
    pt: "O envio falhou (código {status}).",
    en: "Sending failed (code {status}).",
  },

  /* ---------- Agendadas ---------- */
  {
    from: [
      "Scheduled date must be in the future",
      "scheduledFor must be in the future.",
    ],
    pt: "A data agendada tem de ser no futuro.",
    en: "The scheduled date must be in the future.",
  },
  {
    from: [
      "Invalid scheduledFor date",
      "Invalid scheduled_for",
      "scheduledFor must be a valid date.",
    ],
    pt: "A data agendada não é válida.",
    en: "The scheduled date isn't valid.",
  },
  {
    from: ["Invalid timezone"],
    pt: "O fuso horário não é válido.",
    en: "The time zone isn't valid.",
  },
  {
    from: ["Failed to schedule broadcast"],
    pt: "Não foi possível agendar a mensagem.",
    en: "Couldn't schedule the message.",
  },
  {
    from: ["Only queued broadcasts can be updated.", "Invalid manual status update."],
    pt: "Só se podem alterar mensagens que ainda estão agendadas.",
    en: "Only messages that are still scheduled can be changed.",
  },
  {
    from: ["Only queued or cancelled broadcasts can be deleted."],
    pt: "Só se podem eliminar mensagens agendadas ou canceladas.",
    en: "Only scheduled or cancelled messages can be deleted.",
  },
  {
    from: ["The channel of a scheduled broadcast cannot be changed."],
    pt: "O canal de uma mensagem agendada não se pode mudar.",
    en: "A scheduled message's channel can't be changed.",
  },
  {
    from: ["Scheduled broadcast not found"],
    pt: "Esta mensagem agendada já não existe.",
    en: "This scheduled message no longer exists.",
  },
  {
    from: ["Could not lock broadcast for processing"],
    pt: "Esta mensagem já estava a ser enviada.",
    en: "This message was already being sent.",
  },

  /* ---------- Sequências ---------- */
  {
    from: [
      "Read chain scheduled. Message 1 will be sent at the scheduled time, then the next messages will continue after read receipts.",
    ],
    pt: "A mensagem 1 vai ser enviada à hora agendada. As seguintes continuam depois de cada leitura.",
    en: "Message 1 will be sent at the scheduled time. The next ones follow after each read.",
  },
  {
    from: ["Message sequences only support WhatsApp and Teams."],
    pt: "As sequências só funcionam no WhatsApp e no Teams.",
    en: "Sequences only work on WhatsApp and Teams.",
  },
  {
    from: [
      "Message sequences are turned off for this organization.",
      "Read chains are disabled for this organization.",
    ],
    pt: "As sequências de mensagens estão desligadas nesta organização.",
    en: "Message sequences are turned off for this organisation.",
  },
  {
    from: ["A message sequence must have between 2 and {max} messages."],
    pt: "Uma sequência tem de ter entre 2 e {max} mensagens.",
    en: "A sequence must have between 2 and {max} messages.",
  },
  {
    from: ["A read chain must have between 2 and 10 steps."],
    pt: "Uma sequência tem de ter entre 2 e 10 mensagens.",
    en: "A sequence must have between 2 and 10 messages.",
  },
  {
    from: ["Message {n} is empty. Add text, files, or images."],
    pt: "A mensagem {n} está vazia. Junta texto, ficheiros ou imagens.",
    en: "Message {n} is empty. Add text, files or images.",
  },
  {
    from: [
      "Read chain failed for all recipients.",
      "Scheduled read chain failed for all recipients",
    ],
    pt: "A sequência falhou para todos os destinatários.",
    en: "The sequence failed for all recipients.",
  },
  {
    from: [
      "Failed to create read chain",
      "Could not create the first message of the sequence.",
    ],
    pt: "Não foi possível criar a sequência.",
    en: "Couldn't create the sequence.",
  },
  {
    from: [
      "Could not close the message sequence",
      "Failed to close message chain",
      "Failed to close chain",
    ],
    pt: "Não foi possível cancelar a sequência. Atualiza a página e tenta outra vez.",
    en: "Couldn't cancel the sequence. Refresh the page and try again.",
  },
  {
    from: [
      "Could not remove the message",
      "Failed to remove the message",
      "Failed to remove the chain message",
    ],
    pt: "Não foi possível tirar a mensagem.",
    en: "Couldn't remove the message.",
  },
  {
    from: [
      "Could not edit the message",
      "Failed to edit the message",
      "Failed to edit the chain message",
    ],
    pt: "Não foi possível editar a mensagem.",
    en: "Couldn't edit the message.",
  },
  {
    from: ["Cancelled by admin", "Stopped by admin"],
    pt: "Cancelada por um administrador.",
    en: "Cancelled by an administrator.",
  },
  {
    from: ["Cancelled because the user's assistant changed"],
    pt: "Cancelada porque o assistente da pessoa mudou.",
    en: "Cancelled because the person's assistant changed.",
  },
  {
    from: [
      "The message could not be recorded. Read tracking may not advance.",
      "No provider message id was returned. Read tracking may not advance.",
      "Message was sent, but it could not be recorded. Read tracking may not advance.",
      "Message was sent, but no provider message id was returned. Read tracking may not advance.",
    ],
    pt: "A mensagem saiu, mas pode não se saber quando for lida. A sequência pode parar aqui.",
    en: "The message was sent, but we may not know when it's read. The sequence may stop here.",
  },
  {
    from: [
      "Delayed read chain step failed.",
      "Failed to process scheduled chain recipient.",
      "Could not find step 1 for scheduled read chain.",
      "Could not find delayed chain step",
      "Failed to process read chain",
      "Failed to process read chain message.",
      "Chain {x}",
      "All chain steps completed.",
      "Next step was already created, scheduled, or sent.",
      "Step 1 delivery already exists.",
      "Message is not part of a read chain",
      "Message is not part of a read chain.",
      "Message is missing chain recipient or step metadata.",
      "Message chain metadata does not match its organization and user.",
      "Message is not marked as read yet. Use sync-read-receipts first or wait for Bird/prod webhook.",
      "Complete message chain delivery context is required",
    ],
    pt: "Não foi possível avançar a sequência.",
    en: "Couldn't move the sequence forward.",
  },

  /* ---------- Quiz, sondagem e pergunta aberta ---------- */
  {
    from: ["Message {n}: {rest}"],
    pt: "Mensagem {n}: {rest}",
    en: "Message {n}: {rest}",
    translate: ["rest"],
  },
  {
    from: ["Quiz is missing", "question must be an object"],
    pt: "Falta a pergunta.",
    en: "The question is missing.",
  },
  {
    from: ["Survey is missing"],
    pt: "Falta a sondagem.",
    en: "The survey is missing.",
  },
  {
    from: ["Unsupported question kind"],
    pt: "Este tipo de pergunta não existe.",
    en: "This question type doesn't exist.",
  },
  {
    from: ["The quiz question cannot be empty", "The survey question cannot be empty"],
    pt: "Escreve a pergunta.",
    en: "Write the question.",
  },
  {
    from: [
      "The quiz question must have at most {max} characters",
      "The survey question must have at most {max} characters",
    ],
    pt: "A pergunta pode ter até {max} caracteres.",
    en: "The question can have up to {max} characters.",
  },
  {
    from: [
      "A quiz needs between {min} and {max} options",
      "A survey needs between {min} and {max} options",
    ],
    pt: "Junta entre {min} e {max} opções.",
    en: "Add between {min} and {max} options.",
  },
  {
    from: ["Every quiz option needs a label", "Every survey option needs a label"],
    pt: "Todas as opções têm de ter texto.",
    en: "Every option needs text.",
  },
  {
    from: [
      "Quiz options must have at most {max} characters",
      "Survey options must have at most {max} characters",
    ],
    pt: "Cada opção pode ter até {max} caracteres.",
    en: "Each option can have up to {max} characters.",
  },
  {
    from: [
      "Quiz options must be different from each other",
      "Survey options must be different from each other",
    ],
    pt: "As opções têm de ser diferentes umas das outras.",
    en: "The options must be different from each other.",
  },
  {
    from: ["A quiz needs exactly one correct option"],
    pt: "Marca uma opção certa.",
    en: "Mark one correct option.",
  },
  {
    from: ["Quiz feedback must have at most {max} characters"],
    pt: "O feedback pode ter até {max} caracteres.",
    en: "The feedback can have up to {max} characters.",
  },
  {
    from: ["The survey thanks text must have at most {max} characters"],
    pt: "O agradecimento pode ter até {max} caracteres.",
    en: "The thank-you text can have up to {max} characters.",
  },
  {
    from: ["Escreve uma pergunta com até {max} caracteres."],
    pt: "Escreve uma pergunta com até {max} caracteres.",
    en: "Write a question with up to {max} characters.",
  },
  {
    from: ["Escreve a resposta esperada com até {max} caracteres."],
    pt: "Escreve a resposta esperada com até {max} caracteres.",
    en: "Write the expected answer with up to {max} characters.",
  },
  {
    from: ["Question not found"],
    pt: "Esta pergunta já não existe.",
    en: "This question no longer exists.",
  },
  {
    from: ["Answer not found"],
    pt: "Esta resposta já não existe.",
    en: "This answer no longer exists.",
  },
  {
    from: ["Failed to update verdict.", "Failed to update the answer verdict"],
    pt: "Não foi possível guardar a correção.",
    en: "Couldn't save the correction.",
  },
  {
    from: ["Failed to export questions.", "Failed to export questions"],
    pt: "Não foi possível exportar as perguntas.",
    en: "Couldn't export the questions.",
  },

  /* ---------- Sugestões da IA ---------- */
  {
    from: ["Missing prompt", "Falta o pedido da imagem."],
    pt: "Escreve o que queres.",
    en: "Write what you want.",
  },
  {
    from: ["Falta o pedido ou um texto para melhorar."],
    pt: "Escreve um pedido ou um texto para melhorar.",
    en: "Write a request or some text to improve.",
  },
  {
    from: ["Prompt too long"],
    pt: "O pedido é demasiado longo.",
    en: "The request is too long.",
  },
  {
    from: [
      "Image generation failed",
      "Failed to generate image",
      "A imagem não foi gerada.",
    ],
    pt: "Não foi possível criar a imagem.",
    en: "Couldn't create the image.",
  },
  {
    from: ["A imagem ficou maior do que o WhatsApp aceita."],
    pt: "A imagem ficou maior do que o WhatsApp aceita.",
    en: "The image is larger than WhatsApp accepts.",
  },
  {
    from: [
      "Suggestion failed",
      "Failed to suggest message text",
      "A sugestão não foi concluída.",
      "A sugestão devolveu um formato inválido.",
      "A sugestão não é válida.",
    ],
    pt: "Não foi possível criar a sugestão. Tenta outra vez.",
    en: "Couldn't create the suggestion. Try again.",
  },
  {
    from: [
      "A avaliação não foi concluída.",
      "A avaliação devolveu um formato inválido.",
      "O feedback não é válido.",
      "Falta a conversa OpenAI do contacto.",
    ],
    pt: "A IA não conseguiu avaliar a resposta.",
    en: "The AI couldn't evaluate the answer.",
  },

  /* ---------- Links e multimédia ---------- */
  {
    from: ["Tracked link is still in use"],
    pt: "Este link ainda está a ser usado numa mensagem por enviar.",
    en: "This link is still used in a message waiting to be sent.",
  },
  {
    from: ["Link not found", "Tracked link not found", "Missing token"],
    pt: "Este link já não existe.",
    en: "This link no longer exists.",
  },
  {
    from: ["Invalid link name"],
    pt: "O nome do link não é válido.",
    en: "The link name isn't valid.",
  },
  {
    from: [
      "Invalid destination",
      "Tracked link destination not allowed",
      "O destino do link tem de começar por http:// ou https://",
    ],
    pt: "O destino do link tem de começar por http:// ou https://.",
    en: "The link destination must start with http:// or https://.",
  },
  {
    from: ["File is used by a pending message"],
    pt: "Este ficheiro é usado numa mensagem por enviar.",
    en: "This file is used in a message waiting to be sent.",
  },
  {
    from: ["Invalid file"],
    pt: "O ficheiro não é válido.",
    en: "The file isn't valid.",
  },
  {
    from: [
      "Dados de upload inválidos",
      "Invalid multipart form data",
      "Organização em falta para o upload.",
    ],
    pt: "Não foi possível carregar o ficheiro. Tenta outra vez.",
    en: "Couldn't upload the file. Try again.",
  },
  {
    from: ["Payload too large"],
    pt: "O pedido é demasiado grande.",
    en: "The request is too large.",
  },

  /* ---------- Assistentes ---------- */
  {
    from: ["Assistant name is required"],
    pt: "Escreve o nome do assistente.",
    en: "Write the assistant's name.",
  },
  {
    from: ["Assistant is required"],
    pt: "Escolhe um assistente.",
    en: "Choose an assistant.",
  },
  {
    from: ["Assistant text is too long"],
    pt: "O texto do assistente é demasiado longo.",
    en: "The assistant's text is too long.",
  },
  {
    from: ["Assistant not found"],
    pt: "Este assistente já não existe.",
    en: "This assistant no longer exists.",
  },
  {
    from: [
      "Assistant does not belong to this organization",
      "One or more assistants do not belong to this organization",
    ],
    pt: "O assistente não pertence a esta organização.",
    en: "The assistant doesn't belong to this organisation.",
  },
  {
    from: ["Active assistant must be one of assistantIds"],
    pt: "O assistente ativo tem de ser um dos assistentes da pessoa.",
    en: "The active assistant must be one of the person's assistants.",
  },
  {
    from: ["Organization does not have an assistant"],
    pt: "A organização ainda não tem um assistente.",
    en: "The organisation has no assistant yet.",
  },
  {
    from: ["Vector store name is required", "Vector store name cannot be empty"],
    pt: "Escreve o nome da coleção.",
    en: "Write the collection's name.",
  },
  {
    from: ["At least one file is required"],
    pt: "Junta pelo menos um ficheiro.",
    en: "Add at least one file.",
  },
  {
    from: ["One or more files do not belong to this vector store"],
    pt: "Um dos ficheiros já não está nesta coleção.",
    en: "One of the files is no longer in this collection.",
  },
  {
    from: ["Failed to create vector store"],
    pt: "Não foi possível criar a coleção.",
    en: "Couldn't create the collection.",
  },
  {
    from: ["Failed to update vector store"],
    pt: "Não foi possível guardar a coleção.",
    en: "Couldn't save the collection.",
  },
  {
    from: ["Failed to delete vector store"],
    pt: "Não foi possível eliminar a coleção.",
    en: "Couldn't delete the collection.",
  },

  {
    from: ["Vector store and files deleted"],
    pt: "Coleção eliminada.",
    en: "Collection deleted.",
  },

  /* ---------- Automações ---------- */
  {
    from: ["An active inactivity rule already exists for {assistant} on {channel}."],
    pt: "Já existe uma regra de inatividade ativa para este assistente e este canal.",
    en: "There is already an active inactivity rule for this assistant and channel.",
  },
  {
    from: ["This trigger is not available yet"],
    pt: "Este evento ainda não está disponível para automações.",
    en: "This trigger isn't available for automations yet.",
  },
  {
    from: ["Automation rule not found"],
    pt: "Esta regra já não existe.",
    en: "This rule no longer exists.",
  },
  {
    from: ["Cron failed", "Não foi possível executar a automação"],
    pt: "Não foi possível executar a automação.",
    en: "Couldn't run the automation.",
  },
  {
    from: ["No active inactivity rules", "No active message.unread rules"],
    pt: "Não há regras ativas.",
    en: "There are no active rules.",
  },
  {
    from: ["No automation runs due", "No schedule broadcasts due"],
    pt: "Não há nada por enviar agora.",
    en: "There is nothing to send right now.",
  },

  /* ---------- Colaboradores, importação e grupos ---------- */
  {
    from: ["User already exists (duplicate key)."],
    pt: "Já existe uma pessoa com estes dados.",
    en: "Someone with these details already exists.",
  },
  {
    from: [
      "User not found",
      "Invalid user id",
      "User not found while materializing automation run",
    ],
    pt: "Esta pessoa já não existe.",
    en: "This person no longer exists.",
  },
  {
    from: ["User limit reached for this organization"],
    pt: "A organização atingiu o limite de colaboradores do plano.",
    en: "The organisation has reached its plan's collaborator limit.",
  },
  {
    from: ["User limit reached"],
    pt: "Limite de utilizadores atingido.",
    en: "User limit reached",
  },
  {
    from: ["Multiple users match this email in this tenant"],
    pt: "Há mais do que uma pessoa com este email.",
    en: "More than one person has this email.",
  },
  {
    from: ["One or more users do not belong to this organization"],
    pt: "Uma das pessoas não pertence a esta organização.",
    en: "One of the people doesn't belong to this organisation.",
  },
  {
    from: ["ids required"],
    pt: "Escolhe pelo menos uma pessoa.",
    en: "Choose at least one person.",
  },
  {
    from: ["No email, Teams AAD Object ID, or phone number found"],
    pt: "Falta o email, o telemóvel ou o Teams AAD Object ID.",
    en: "No email, Teams AAD Object ID, or phone number found",
  },
  {
    from: [
      "Multiple matching users found. Email, phone, or Teams AAD Object ID belong to different users.",
    ],
    pt: "O email, o telemóvel e o Teams AAD Object ID são de pessoas diferentes.",
    en: "Multiple matching users found. Email, phone, or Teams AAD Object ID belong to different users.",
  },
  {
    from: ["Missing name"],
    pt: "Falta o nome.",
    en: "Missing name",
  },
  {
    from: ["Unknown tag(s): {tags}"],
    pt: "Grupos que não existem: {tags}",
    en: "Groups that don't exist: {tags}",
  },
  {
    from: ["Duplicate row for the same existing user"],
    pt: "Linha repetida para a mesma pessoa.",
    en: "Duplicate row for the same existing user",
  },
  {
    from: ["Duplicate email in import file"],
    pt: "Email repetido no ficheiro.",
    en: "Duplicate email in import file",
  },
  {
    from: ["Duplicate Teams AAD Object ID in import file"],
    pt: "Teams AAD Object ID repetido no ficheiro.",
    en: "Duplicate Teams AAD Object ID in import file",
  },
  {
    from: ["Duplicate phone number in import file"],
    pt: "Telemóvel repetido no ficheiro.",
    en: "Duplicate phone number in import file",
  },
  {
    from: ["User was created, but no user ID was returned to attach tags."],
    pt: "A pessoa foi criada, mas não foi possível pô-la nos grupos.",
    en: "The person was created, but couldn't be added to the groups.",
  },
  {
    from: ["Import failed"],
    pt: "Não foi possível importar o ficheiro.",
    en: "Couldn't import the file.",
  },
  {
    from: ["Tag name is required.", "Tag name cannot be empty.", "Tag name must be a string."],
    pt: "Escreve o nome do grupo.",
    en: "Write the group's name.",
  },
  {
    from: [
      "Tag name must not exceed {max} characters.",
      "Group name must not exceed {max} characters.",
    ],
    pt: "O nome do grupo pode ter até {max} caracteres.",
    en: "The group name can have up to {max} characters.",
  },
  {
    from: ["Tag color must be a string.", "Tag color must not exceed {max} characters."],
    pt: "A cor do grupo não é válida.",
    en: "The group's colour isn't valid.",
  },
  {
    from: ["A tag with this name already exists."],
    pt: "Já existe um grupo com este nome.",
    en: "A group with this name already exists.",
  },
  {
    from: ["Tag not found", "Group not found", "Group not found.", "Missing tag id"],
    pt: "Este grupo já não existe.",
    en: "This group no longer exists.",
  },
  {
    from: [
      "One or more groups do not belong to this organization",
      "One or more tags do not belong to this organization",
    ],
    pt: "Um dos grupos não pertence a esta organização.",
    en: "One of the groups doesn't belong to this organisation.",
  },
  {
    from: ["tagIds required"],
    pt: "Escolhe pelo menos um grupo.",
    en: "Choose at least one group.",
  },
  {
    from: ["Thread not found", "Thread has no organization"],
    pt: "Esta conversa já não existe.",
    en: "This conversation no longer exists.",
  },
  {
    from: ["Message not found"],
    pt: "Esta mensagem já não existe.",
    en: "This message no longer exists.",
  },

  /* ---------- Organização, equipa e definições ---------- */
  {
    from: ["Field «name» is required.", "Organization name is required"],
    pt: "Escreve o nome da organização.",
    en: "Write the organisation's name.",
  },
  {
    from: [
      "Field «name» must not exceed 150 characters.",
      "name must not exceed 150 characters",
    ],
    pt: "O nome da organização pode ter até 150 caracteres.",
    en: "The organisation's name can have up to 150 characters.",
  },
  {
    from: ["A valid messaging channelId is required."],
    pt: "O id do canal não é válido.",
    en: "The channel id isn't valid.",
  },
  {
    from: ["This messaging channel is already assigned to an organization"],
    pt: "Este canal já está ligado a outra organização.",
    en: "This channel is already connected to another organisation.",
  },
  {
    from: ["This Microsoft Teams tenant ID is already assigned to another organization."],
    pt: "Este Tenant ID do Teams já está ligado a outra organização.",
    en: "This Teams tenant ID is already connected to another organisation.",
  },
  {
    from: ["default_phone_country_code is not supported"],
    pt: "Este indicativo não é suportado.",
    en: "This country code isn't supported.",
  },
  {
    from: [
      "theme must be an object",
      "theme must include primary and secondary colors",
      "theme colors must be valid hexadecimal colors",
    ],
    pt: "As cores não são válidas. Usa o formato #RRGGBB.",
    en: "The colours aren't valid. Use the #RRGGBB format.",
  },
  {
    from: [
      "Escolhe uma imagem PNG, JPEG ou WebP, até 2 MB.",
      "Logo must be a PNG, JPEG, or WebP image",
      "Unsupported logo format",
      "Logo must not exceed 2 MB",
      "A logo file is required",
      "Logo file is empty",
    ],
    pt: "Escolhe uma imagem PNG, JPEG ou WebP, até 2 MB.",
    en: "Choose a PNG, JPEG or WebP image, up to 2 MB.",
  },
  {
    from: ["Não foi possível ler a imagem do favicon."],
    pt: "Não foi possível ler a imagem do favicon.",
    en: "Couldn't read the favicon image.",
  },
  {
    from: ["Não foi possível carregar o favicon"],
    pt: "Não foi possível carregar o favicon.",
    en: "Couldn't upload the favicon.",
  },
  {
    from: ["Não foi possível remover o favicon"],
    pt: "Não foi possível remover o favicon.",
    en: "Couldn't remove the favicon.",
  },
  {
    from: ["Failed to upload organization logo", "Invalid logo path", "Logo not found"],
    pt: "Não foi possível carregar o logótipo.",
    en: "Couldn't upload the logo.",
  },
  {
    from: ["Failed to reset organization logo"],
    pt: "Não foi possível repor o logótipo.",
    en: "Couldn't reset the logo.",
  },
  {
    from: ["Team limit reached"],
    pt: "Chegaste ao máximo de gestores do teu plano.",
    en: "You've reached your plan's maximum number of managers.",
  },
  {
    from: ["Already a member"],
    pt: "Esta pessoa já está nos Gestores.",
    en: "This person is already a manager.",
  },
  {
    from: ["Name taken"],
    pt: "Já existe um tipo com este nome.",
    en: "A type with this name already exists.",
  },
  {
    from: ["Type in use"],
    pt: "Este tipo está a ser usado.",
    en: "This type is in use.",
  },
  {
    from: ["Failed to invite"],
    pt: "Não foi possível enviar o convite.",
    en: "Couldn't send the invitation.",
  },
  {
    from: [
      "Organization not found",
      "Organization not found: {id}",
      "Organization {id} not found",
      "Could not load organization",
    ],
    pt: "Não foi possível encontrar a organização.",
    en: "Couldn't find the organisation.",
  },

  /* ---------- Planos e pagamentos ---------- */
  {
    from: [
      "Plan limit reached: {limit}",
      "Limit reached: {limit}",
    ],
    pt: "Atingiste um limite do teu plano.",
    en: "You've reached one of your plan's limits.",
  },
  {
    from: ["Plan expired", "Organization plan has expired."],
    pt: "O plano da organização terminou.",
    en: "The organisation's plan has ended.",
  },
  {
    from: ["{field} cannot be above {max}"],
    pt: "O valor não pode passar de {max}.",
    en: "The value can't be above {max}.",
  },
  {
    from: ["Nothing to update", "No supported settings fields were provided"],
    pt: "Não há nada para guardar.",
    en: "There is nothing to save.",
  },
  {
    from: ["Purchase not found"],
    pt: "Não encontrámos esta compra.",
    en: "We couldn't find this purchase.",
  },
  {
    from: ["Pagamento de teste: falhado"],
    pt: "Pagamento de teste: falhado",
    en: "Test payment: failed",
  },
  {
    from: ["Invalid price"],
    pt: "O preço não é válido.",
    en: "The price isn't valid.",
  },

  /* ---------- Contacto ---------- */
  {
    from: ["Field too long"],
    pt: "Um dos campos tem texto a mais.",
    en: "One of the fields is too long.",
  },
  {
    from: ["Invalid email address."],
    pt: "O email não é válido.",
    en: "The email address isn't valid.",
  },
  {
    from: ["Please wait before sending another message."],
    pt: "Espera um pouco antes de enviares outra mensagem.",
    en: "Please wait before sending another message.",
  },
  {
    from: ["Something went wrong while sending the form.", "contact-failed"],
    pt: "Não foi possível enviar o formulário. Tenta outra vez.",
    en: "Couldn't send the form. Try again.",
  },

  /* ---------- Sessão, ligação e casos gerais (ficam no fim) ---------- */
  {
    from: [
      "Unauthorized",
      "É necessária uma sessão autenticada para consultar os dados.",
      "A consulta não tem uma sessão autenticada associada.",
    ],
    pt: "A tua sessão terminou. Entra outra vez.",
    en: "Your session has ended. Sign in again.",
  },
  {
    from: ["Forbidden", "Authorization check failed"],
    pt: "Não tens permissão para fazer isto.",
    en: "You don't have permission to do this.",
  },
  {
    from: ["Not found"],
    pt: "Não encontrado.",
    en: "Not found.",
  },
  {
    from: [
      "Failed to fetch",
      "Load failed",
      "NetworkError when attempting to fetch resource.",
      "temporarily unavailable",
      "Service Unavailable",
      "Bad Gateway",
      "Gateway Timeout",
    ],
    pt: "Não foi possível ligar ao servidor. Verifica a ligação e tenta outra vez.",
    en: "Couldn't reach the server. Check your connection and try again.",
  },
  {
    from: [
      "OpenAI did not {x}",
      "OpenAI returned {x}",
      "OpenAI response failed",
      "OpenAI conversation ID is required",
      "Failed to fetch {file} from Supabase Storage: {status}",
      "Could not create signed URL for {file}",
    ],
    pt: "O serviço de IA não respondeu. Tenta outra vez.",
    en: "The AI service didn't respond. Try again.",
  },
  {
    general: true,
    from: ["Failed to create {x}"],
    pt: "Não foi possível criar.",
    en: "Couldn't create it.",
  },
  {
    general: true,
    from: ["Failed to delete {x}", "Failed to remove {x}", "Could not delete {x}"],
    pt: "Não foi possível eliminar.",
    en: "Couldn't delete it.",
  },
  {
    general: true,
    from: [
      "Failed to update {x}",
      "Failed to save {x}",
      "Failed to change {x}",
      "Failed to edit {x}",
      "Failed to connect {x}",
      "Failed to extend {x}",
      "Failed to cancel {x}",
    ],
    pt: "Não foi possível guardar as alterações.",
    en: "Couldn't save the changes.",
  },
  {
    general: true,
    from: [
      "Failed to load {x}",
      "Failed to fetch {x}",
      "Failed to build {x}",
      "Failed to render {x}",
      "Failed to export {x}",
      "Could not load {x}",
    ],
    pt: "Não foi possível carregar os dados. Tenta outra vez.",
    en: "Couldn't load the data. Try again.",
  },
  {
    general: true,
    from: [
      "Invalid {x}",
      "invalid op",
      "Missing {x}",
      "{x} is required",
      "{x} is required.",
      "{x} must be {y}",
      "from must be before to",
      "No valid fields provided to update.",
      "No {x} were provided",
      "Organização inválida",
      "Corpo JSON inválido",
      "A avaliação pela IA tem de ser um valor booleano.",
    ],
    pt: "Faltam dados ou há dados que não são válidos. Atualiza a página e tenta outra vez.",
    en: "Some details are missing or aren't valid. Refresh the page and try again.",
  },
  {
    general: true,
    from: [
      "Internal error. Check Server Logs",
      "Internal Server Error",
      "Request failed",
      "Request refused",
      "Failed to {x}",
      "Could not {x}",
      "Unsupported {x}",
      "{x} does not belong to {y}",
      "{x} does not match {y}",
      "{x} is missing {y}",
      "Logo download failed with status {status}",
      "Vector store has no OpenAI vector store ID",
      "Owner has no email",
      "Organization {id} has no plan",
      "Unknown limit: {limit}",
      "Demo plan not found",
      "billing {status}",
      "checkout {status}",
      "test-payment {status}",
      "access {status}",
      "view-as {status}",
      "team {status}",
    ],
    pt: "Não foi possível concluir o pedido. Tenta outra vez.",
    en: "Couldn't complete the request. Try again.",
  },
];
