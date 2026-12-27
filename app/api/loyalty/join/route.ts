import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    fullName?: string;
    phoneE164?: string;
    segment?: "adult" | "kid";
  };

  const fullName = body.fullName?.trim();
  const phoneE164 = body.phoneE164?.replace(/\s+/g, "");
  const segment = body.segment === "kid" ? "kid" : "adult";

  if (!fullName || !phoneE164) {
    return NextResponse.json(
      { error: "Nombre y teléfono son obligatorios" },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: customer, error: custErr } = await supabase
    .from("loyalty_customers")
    .upsert(
      { full_name: fullName, phone_e164: phoneE164, segment },
      { onConflict: "phone_e164" }
    )
    .select()
    .single();

  if (custErr || !customer) {
    return NextResponse.json(
      { error: custErr?.message ?? "No se pudo guardar cliente" },
      { status: 500 }
    );
  }

  const { data: existingCard } = await supabase
    .from("loyalty_cards")
    .select("*")
    .eq("customer_id", customer.id)
    .maybeSingle();

  const card =
    existingCard ??
    (
      await supabase
        .from("loyalty_cards")
        .insert({ customer_id: customer.id, stamps_count: 0, stamps_goal: 8 })
        .select()
        .single()
    ).data;

  return NextResponse.json({ customer, card });
}