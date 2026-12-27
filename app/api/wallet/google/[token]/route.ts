import { NextRequest, NextResponse } from "next/server";
import { SignJWT, importPKCS8 } from "jose";

export const runtime = "nodejs";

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

    const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
    const classSuffix = process.env.GOOGLE_WALLET_CLASS_ID || "ecstudiio_loyalty_class";
    const clientEmail = process.env.GOOGLE_WALLET_CLIENT_EMAIL;
    const rawPrivateKey = process.env.GOOGLE_WALLET_PRIVATE_KEY;

    if (!issuerId || !clientEmail || !rawPrivateKey) {
      return NextResponse.json(
        { error: "Faltan variables de entorno de Google Wallet en el servidor." },
        { status: 500 }
      );
    }

    // Opcional: si ya quieres pasar ?name=Ezequiel&stamps=1 en la URL del botón
    const name = req.nextUrl.searchParams.get("name") || "Cliente EC Studio";
    const stamps = Number(req.nextUrl.searchParams.get("stamps") || "0");
    const safeStamps = Number.isFinite(stamps) ? Math.max(0, Math.min(8, stamps)) : 0;

    const classId = `${issuerId}.${classSuffix}`;
    const objectSuffix = cleanToken.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);
    const objectId = `${issuerId}.${objectSuffix}`;

    const loyaltyClass = {
      id: classId,
      issuerName: "EC Studio Barbershop",
      programName: "Tarjeta de Fidelidad",
      reviewStatus: "UNDER_REVIEW",
      hexBackgroundColor: "#0a0a0a",
    };

    const loyaltyObject = {
      id: objectId,
      classId,
      state: "ACTIVE",
      accountId: objectSuffix,
      accountName: name,
      loyaltyPoints: {
        label: "Sellos",
        balance: {
          string: `${safeStamps}/8`,
        },
      },
      barcode: {
        type: "QR_CODE",
        value: cleanToken,
        alternateText: "Muestra este QR en caja",
      },
      textModulesData: [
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
    };

    const privateKeyPem = rawPrivateKey.replace(/\\n/g, "\n");
    const privateKey = await importPKCS8(privateKeyPem, "RS256");

    const claims = {
      iss: clientEmail,
      aud: "google",
      typ: "savetowallet",
      origins: [req.nextUrl.origin],
      payload: {
        loyaltyClasses: [loyaltyClass],
        loyaltyObjects: [loyaltyObject],
      },
    };

    const jwt = await new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuedAt()
      .sign(privateKey);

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