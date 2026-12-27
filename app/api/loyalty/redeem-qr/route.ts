import { NextRequest, NextResponse } from "next/server";
import { verifyQrToken } from "@/lib/loyalty-qr";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type CardRow = {
  id: string;
  customer_id?: string | null;
  qr_token?: string | null;
  stamps_count?: number | null;
  stamps_goal?: number | null;
  free_cuts_redeemed?: number | null;
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { token?: string; service?: string };
    const rawToken = (body?.token || "").trim();
    const service = (body?.service || "Corte Adulto (RD$500)").trim();

    if (!rawToken) {
      return NextResponse.json(
        { error: "Falta el token del QR." },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdmin();
    const signedPayload = verifyQrToken(rawToken);
    let card: CardRow | null = null;

    if (signedPayload?.cardId) {
      const { data } = await supabaseAdmin
        .from("loyalty_cards")
        .select("id, customer_id, qr_token, stamps_count, stamps_goal, free_cuts_redeemed")
        .or(`id.eq.${signedPayload.cardId},qr_token.eq.${signedPayload.cardId}`)
        .maybeSingle();
      card = (data as CardRow | null) ?? null;
    } else if (UUID_REGEX.test(rawToken)) {
      const { data: byQr } = await supabaseAdmin
        .from("loyalty_cards")
        .select("id, customer_id, qr_token, stamps_count, stamps_goal, free_cuts_redeemed")
        .eq("qr_token", rawToken)
        .maybeSingle();
      card = (byQr as CardRow | null) ?? null;

      if (!card) {
        const { data: byId } = await supabaseAdmin
          .from("loyalty_cards")
          .select("id, customer_id, qr_token, stamps_count, stamps_goal, free_cuts_redeemed")
          .eq("id", rawToken)
          .maybeSingle();
        card = (byId as CardRow | null) ?? null;
      }

      if (!card) {
        const { data: byCustomer } = await supabaseAdmin
          .from("loyalty_cards")
          .select("id, customer_id, qr_token, stamps_count, stamps_goal, free_cuts_redeemed")
          .eq("customer_id", rawToken)
          .maybeSingle();
        card = (byCustomer as CardRow | null) ?? null;
      }
    }

    if (!card) {
      return NextResponse.json(
        { error: "QR inválido o vencido" },
        { status: 404 }
      );
    }

    const goal = Number(card.stamps_goal ?? 8) > 0 ? Number(card.stamps_goal ?? 8) : 8;
    const currentStamps = Number(card.stamps_count ?? 0);
    const currentFreeCuts = Number(card.free_cuts_redeemed ?? 0);

    let nextStamps = currentStamps + 1;
    let nextFreeCuts = currentFreeCuts;
    let redeemedFreeCut = false;

    if (nextStamps >= goal) {
      nextStamps = 0;
      nextFreeCuts = currentFreeCuts + 1;
      redeemedFreeCut = true;
    }

    const { error: updateError } = await supabaseAdmin
      .from("loyalty_cards")
      .update({
        stamps_count: nextStamps,
        free_cuts_redeemed: nextFreeCuts,
      })
      .eq("id", card.id);

    if (updateError) {
      console.error("Error updating loyalty_cards:", updateError);
      return NextResponse.json(
        { error: "No se pudo actualizar el sello en la base de datos." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      service,
      stamps_count: nextStamps,
      stamps_goal: goal,
      free_cuts_redeemed: nextFreeCuts,
      message: redeemedFreeCut
        ? `¡Meta alcanzada! Corte gratis sumado (${nextFreeCuts} canjeados).`
        : `+1 sello sumado (${nextStamps}/${goal}) — ${service}.`,
    });
  } catch (err) {
    console.error("Error in /api/loyalty/redeem-qr:", err);
    return NextResponse.json(
      { error: "Error interno al procesar el QR." },
      { status: 500 }
    );
  }
}
