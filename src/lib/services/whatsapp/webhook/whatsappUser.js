import {
  getUserByNumber,
  getUserByWhatsappBsuid,
  getUserByBirdContactId,
} from "@/lib/repos/users/user.repo";
import { splitE164 } from "@/lib/whatsapp/E164";

async function findUserFromPhone(rawPhone, organizationId) {
  if (!organizationId) {
    return null;
  }

  const digits = String(rawPhone || "").replace(/\D/g, "");

  const { nationalNumber } = splitE164(rawPhone || "");

  let user = null;

  if (nationalNumber) {
    user = await getUserByNumber(nationalNumber, organizationId);
  }

  if (!user && digits) {
    user = await getUserByNumber(digits, organizationId);
  }

  return user;
}

export async function findUserFromWhatsappIdentity(identity, organizationId) {
  if (!organizationId) {
    return null;
  }

  if (identity.whatsappBsuid) {
    const user = await getUserByWhatsappBsuid(
      identity.whatsappBsuid,
      organizationId,
    );

    if (user) {
      return user;
    }
  }

  if (identity.birdContactId) {
    const user = await getUserByBirdContactId(
      identity.birdContactId,
      organizationId,
    );

    if (user) {
      return user;
    }
  }

  if (identity.phoneNumber) {
    return await findUserFromPhone(identity.phoneNumber, organizationId);
  }

  return null;
}
