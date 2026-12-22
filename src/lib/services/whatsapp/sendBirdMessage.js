import { normalizeId } from "@/lib/conversations/conversationItems";

function extractBirdMessageId(data) {
  return (
    data?.id ||
    data?.message?.id ||
    data?.payload?.id ||
    data?.result?.id ||
    data?.results?.[0]?.id ||
    data?.messages?.[0]?.id ||
    null
  );
}

function buildReceiverContact({ contactId, phoneNumber, whatsappBsuid }) {
  if (contactId) {
    return {
      id: contactId,
    };
  }

  if (phoneNumber) {
    return {
      identifierKey: "phonenumber",

      identifierValue: phoneNumber,
    };
  }

  if (whatsappBsuid) {
    return {
      identifierKey: "whatsappbsuid",

      identifierValue: whatsappBsuid,
    };
  }

  return null;
}

export async function sendBirdMessage({
  channelId,
  contactId,
  phoneNumber,
  whatsappBsuid,
  body,
}) {
  const cleanChannelId = normalizeId(channelId);

  const receiverContact = buildReceiverContact({
    contactId: normalizeId(contactId),

    phoneNumber: normalizeId(phoneNumber),

    whatsappBsuid: normalizeId(whatsappBsuid),
  });

  if (!cleanChannelId) {
    return {
      ok: false,

      status: 400,

      data: {
        error: "Missing MessageBird/Bird channelId",
      },

      providerMessageId: null,
    };
  }

  if (!receiverContact) {
    return {
      ok: false,

      status: 400,

      data: {
        error: "Missing MessageBird/Bird contactId",
      },

      providerMessageId: null,
    };
  }

  if (!process.env.WORKSPACE_ID) {
    return {
      ok: false,

      status: 500,

      data: {
        error: "Missing WORKSPACE_ID env variable",
      },

      providerMessageId: null,
    };
  }

  if (!process.env.BIRD_API_KEY) {
    return {
      ok: false,

      status: 500,

      data: {
        error: "Missing BIRD_API_KEY env variable",
      },

      providerMessageId: null,
    };
  }

  let res;

  try {
    res = await fetch(
      `https://api.bird.com/workspaces/${process.env.WORKSPACE_ID}/channels/${cleanChannelId}/messages`,
      {
        method: "POST",

        headers: {
          Authorization: `AccessKey ${process.env.BIRD_API_KEY}`,

          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          receiver: {
            contacts: [receiverContact],
          },

          body,
        }),
      },
    );
  } catch (err) {
    return {
      ok: false,

      status: 500,

      data: {
        error: "Failed to call Bird API",

        message: err?.message || String(err),
      },

      providerMessageId: null,
    };
  }

  const raw = await res.text();

  let data;

  try {
    data = JSON.parse(raw);
  } catch {
    data = raw;
  }

  return {
    ok: res.ok,

    status: res.status,

    data,

    providerMessageId: extractBirdMessageId(data),
  };
}
