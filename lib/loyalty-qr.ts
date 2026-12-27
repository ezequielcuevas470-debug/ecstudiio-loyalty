import crypto from "crypto";

export interface QrPayload {
  cardId: string;
  nonce: string;
  exp: number;
}

function getSecret(): string {
  const secret = process.env.LOYALTY_QR_SECRET;
  if (!secret) throw new Error("Falta LOYALTY_QR_SECRET");
  return secret;
}

export function signQrToken(cardId: string, ttlSeconds = 90): string {
  const payload: QrPayload = {
    cardId,
    nonce: crypto.randomUUID(),
    exp: Date.now() + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyQrToken(token: string): QrPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;

  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as QrPayload;
    if (!payload.cardId || !payload.nonce || typeof payload.exp !== "number") {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}