import { NextRequest, NextResponse } from "next/server";
import { signQrToken } from "@/lib/loyalty-qr";

export async function GET(req: NextRequest) {
  const cardId = req.nextUrl.searchParams.get("cardId");
  if (!cardId) {
    return NextResponse.json({ error: "Falta cardId" }, { status: 400 });
  }
  const token = signQrToken(cardId, 90);
  return NextResponse.json({ token, expiresInSeconds: 90 });
}