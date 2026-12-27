import { NextRequest, NextResponse } from "next/server";
import { verifyQrToken } from "@/lib/loyalty-qr";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    token?: string;
    segment?: "adult" | "kid";
  };

  if (!body.token) {
    return NextResponse.json({ error: "Token requerido" }, { status: 400 });
  }

  const payload = verifyQrToken(body.token);
  if (!payload) {
    return NextResponse.json(
      { error: "QR inválido o vencido" },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: card, error: cardErr } = await supabase
    .from("loyalty_cards")
    .select("id, customer_id, stamps_count, stamps_goal, rewards_redeemed")
    .eq("id", payload.cardId)
    .single();

  if (cardErr || !card) {
    return NextResponse.json(
      { error: "Tarjeta no encontrada" },
      { status: 404 }
    );
  }

  const segment = body.segment === "kid" ? "kid" : "adult";
  const serviceName = segment === "kid" ? "Corte Niño" : "Corte Adulto";
  const amountDop = segment === "kid" ? 300 : 500;

  const { error: txErr } = await supabase.from("stamp_transactions").insert({
    card_id: card.id,
    service_name: serviceName,
    amount_dop: amountDop,
    nonce: payload.nonce,
  });

  if (txErr) {
    return NextResponse.json(
      { error: "Este QR ya fue usado" },
      { status: 409 }
    );
  }

  const nextStamps = card.stamps_count + 1;
  const rewardUnlocked = nextStamps >= card.stamps_goal;

  const { data: updated, error: updErr } = await supabase
    .from("loyalty_cards")
    .update({
      stamps_count: rewardUnlocked ? 0 : nextStamps,
      rewards_redeemed: rewardUnlocked
        ? card.rewards_redeemed + 1
        : card.rewards_redeemed,
      updated_at: new Date().toISOString(),
    })
    .eq("id", card.id)
    .select()
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  const reminderDate = new Date(
    Date.now() + 14 * 24 * 60 * 60 * 1000
  ).toISOString();
  await supabase.from("whatsapp_reminders").insert({
    customer_id: card.customer_id,
    scheduled_for: reminderDate,
    template_name: rewardUnlocked
      ? "reward_unlocked_ecstudiio"
      : "retouch_14d_ecstudiio",
    status: "pending",
  });

  return NextResponse.json({
    ok: true,
    card: updated,
    rewardUnlocked,
  });
}