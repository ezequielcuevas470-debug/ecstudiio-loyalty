import { NextRequest, NextResponse } from "next/server";
import { createSign } from "node:crypto";

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function normalizePrivateKey(rawKey: string): string {
  return rawKey
    .trim()
    .replace(/^"+|"+$/g, "")
    .replace(/\\n/g, "\n");
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const cleanToken = decodeURIComponent(token || "").trim();

    if (!cleanToken) {
      return NextResponse.json({ error: "Token QR inválido." }, { status: 400 });
    }

    const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID?.trim();
    const classSuffix = (
      process.env.GOOGLE_WALLET_CLASS_ID || "ecstudiio_loyalty_class"
    ).trim();
    const clientEmail = process.env.GOOGLE_WALLET_CLIENT_EMAIL?.trim();
    const rawPrivateKey = process.env.GOOGLE_WALLET_PRIVATE_KEY;

    if (!issuerId || !clientEmail || !rawPrivateKey) {
      return NextResponse.json(
        { error: "Faltan variables de entorno de Google Wallet en el servidor." },
        { status: 500 }
      );
    }

    const name = (req.nextUrl.searchParams.get("name") || "Cliente EC Studio").trim();
    const stamps = Number(req.nextUrl.searchParams.get("stamps") || "0");
    const safeStamps = Number.isFinite(stamps)
      ? Math.max(0, Math.min(8, Math.floor(stamps)))
      : 0;

    const classId = `${issuerId}.${classSuffix}`;
    const objectSuffix = cleanToken
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 56);
    const objectId = `${issuerId}.${objectSuffix}_v2`;

    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const payload = base64UrlEncode(
      JSON.stringify({
        iss: clientEmail,
        aud: "google",
        typ: "savetowallet",
        iat: now,
        origins: [req.nextUrl.origin],
        payload: {
          loyaltyClasses: [
            {
              id: classId,
              issuerName: "EC Studio Barbershop",
              localizedIssuerName: {
                defaultValue: {
                  language: "es-419",
                  value: "EC Studio Barbershop",
                },
              },
              programName: "Tarjeta de Fidelidad",
              localizedProgramName: {
                defaultValue: {
                  language: "es-419",
                  value: "Tarjeta de Fidelidad",
                },
              },
              countryCode: "DO",
              hexBackgroundColor: "#0a0a0a",
              reviewStatus: "UNDER_REVIEW",
            },
          ],
          loyaltyObjects: [
            {
              id: objectId,
              classId,
              state: "ACTIVE",
              accountId: objectSuffix,
              accountName: name,
              loyaltyPoints: {
                label: "Sellos",
                balance: {
                  int: safeStamps,
                },
              },
              barcode: {
                type: "QR_CODE",
                value: cleanToken,
                alternateText: `Sellos: ${safeStamps}/8 — Muestra este QR en caja`,
              },
              textModulesData: [
                {
                  header: "Progreso",
                  body: `${safeStamps}/8 sellos acumulados`,
                  id: "progress_info",
                },
                {
                  header: "Premio",
                  body: "8 sellos = 1 corte gratis",
                  id: "reward_info",
                },
                {
                  header: "Servicios",
                  body: "Adulto RD$500 | Niño RD$300",
                  id: "pricing_info",
                },
              ],
            },
          ],
        },
      })
    );

    const signingInput = `${header}.${payload}`;
    const privateKeyPem = normalizePrivateKey(rawPrivateKey);
    const signer = createSign("RSA-SHA256");
    signer.update(signingInput);
    signer.end();
    const signature = base64UrlEncode(signer.sign(privateKeyPem));
    const jwt = `${signingInput}.${signature}`;

    return NextResponse.redirect(`https://pay.google.com/gp/v/save/${jwt}`, 302);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo generar el pase de Google Wallet.",
      },
      { status: 500 }
    );
  }
}