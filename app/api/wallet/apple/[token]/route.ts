import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cleanToken = decodeURIComponent(token || "").trim();

  if (!cleanToken) {
    return NextResponse.json({ error: "Token QR inválido." }, { status: 400 });
  }

  const passTypeIdentifier = process.env.APPLE_PASS_TYPE_IDENTIFIER;
  const teamIdentifier = process.env.APPLE_TEAM_IDENTIFIER;

  if (!passTypeIdentifier || !teamIdentifier) {
    return NextResponse.json(
      {
        error:
          "Apple Wallet aún no está configurado. Agrega APPLE_PASS_TYPE_IDENTIFIER, APPLE_TEAM_IDENTIFIER y tus certificados firmados (.pem) para emitir archivos .pkpass.",
      },
      { status: 501 }
    );
  }

  return NextResponse.json(
    {
      status: "pending_certificates",
      token: cleanToken,
      passTypeIdentifier,
      teamIdentifier,
    },
    { status: 501 }
  );
}