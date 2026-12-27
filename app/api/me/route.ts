import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") || "").trim();

  if (!token) {
    return NextResponse.json({ customer: null }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("loyalty_customers")
    .select("token, name, phone, stamps")
    .eq("token", token)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ customer: null }, { status: 404 });
  }

  return NextResponse.json({ customer: data });
}