import crypto from "crypto";

const SIGNING_KEY = process.env.MESSAGEBIRD_SIGNING_KEY;

export function isFreshTimestamp(timestamp, toleranceSeconds = 300) {
  const numericTimestamp = Number(timestamp);

  if (!Number.isFinite(numericTimestamp)) {
    return false;
  }

  const timestampMs =
    numericTimestamp > 1e12 ? numericTimestamp : numericTimestamp * 1000;

  return Math.abs(Date.now() - timestampMs) <= toleranceSeconds * 1000;
}

export function isValidBirdSignature(sigB64, ts, fullUrl, raw) {
  if (!SIGNING_KEY || !sigB64 || !ts || !fullUrl) {
    return false;
  }

  const bodyHash = crypto.createHash("sha256").update(raw).digest();

  const payload = Buffer.concat([Buffer.from(`${ts}\n${fullUrl}\n`), bodyHash]);

  const expected = crypto
    .createHmac("sha256", SIGNING_KEY)
    .update(payload)
    .digest();

  const received = Buffer.from(sigB64, "base64");

  if (received.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(expected, received);
}
