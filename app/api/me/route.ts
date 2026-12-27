import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") || "").trim();

  if (!token) {
    return NextResponse.json({ customer: null, card: null }, { status: 400 });
  }

  const supabaseAdmin = getSupabaseAdmin();

  const { data, error } = await supabaseAdmin
    .from("loyalty_customers")
    .select("token, name, phone, stamps")
    .eq("token", token)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ customer: null, card: null }, { status: 404 });
  }

  return NextResponse.json({
    customer: {
      id: data.token,
      full_name: data.name,
      phone_e164: data.phone,
    },
    card: {
      qr_token: data.token,
      stamps_count: Number(data.stamps ?? 0),
      stamps_goal: 8,
      free_cuts_redeemed: 0,
    },
  });
}