import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

type RecordRow = Record<string, unknown>;

function firstString(row: RecordRow, keys: string[], fallback = ""): string {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return fallback;
}

function firstNumber(row: RecordRow, keys: string[], fallback: number): number {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

async function findRowByToken(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  table: string,
  token: string
): Promise<RecordRow | null> {
  const candidateColumns = ["qr_token", "token", "id"];

  for (const col of candidateColumns) {
    const { data, error } = await supabaseAdmin
      .from(table)
      .select("*")
      .eq(col, token)
      .maybeSingle();

    if (!error && data) {
      return data as RecordRow;
    }
  }

  return null;
}

export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") || "").trim();

  if (!token) {
    return NextResponse.json({ customer: null, card: null }, { status: 400 });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    // 1) Intenta en la tabla principal de clientes/tarjetas
    let primaryRow = await findRowByToken(
      supabaseAdmin,
      "loyalty_customers",
      token
    );
    let cardRow: RecordRow | null = null;
    let customerRow: RecordRow | null = primaryRow;

    // 2) Si no está ahí, revisa tabla de tarjetas (esquema separado)
    if (!primaryRow) {
      cardRow = await findRowByToken(supabaseAdmin, "loyalty_cards", token);
      if (cardRow) {
        const customerId = firstString(cardRow, ["customer_id", "user_id"]);
        if (customerId) {
          const { data } = await supabaseAdmin
            .from("loyalty_customers")
            .select("*")
            .eq("id", customerId)
            .maybeSingle();
          customerRow = (data as RecordRow | null) ?? null;
        }
      }
    }

    if (!customerRow && !cardRow) {
      return NextResponse.json(
        { customer: null, card: null },
        { status: 404 }
      );
    }

    const sourceCard = cardRow ?? customerRow ?? {};
    const sourceCustomer = customerRow ?? cardRow ?? {};

    const qrToken = firstString(
      sourceCard,
      ["qr_token", "token", "id"],
      token
    );
    const customerId = firstString(
      sourceCustomer,
      ["id", "customer_id"],
      qrToken
    );
    const fullName = firstString(
      sourceCustomer,
      ["full_name", "name"],
      "Cliente EC Studio"
    );
    const phoneE164 = firstString(sourceCustomer, ["phone_e164", "phone"], "");
    const rawSegment = firstString(sourceCustomer, ["segment"], "adult");
    const segment: "adult" | "kid" = rawSegment === "kid" ? "kid" : "adult";

    const stampsCount = firstNumber(
      sourceCard,
      ["stamps_count", "stamps"],
      0
    );
    const stampsGoal = firstNumber(
      sourceCard,
      ["stamps_goal", "goal"],
      8
    );
    const freeCutsRedeemed = firstNumber(
      sourceCard,
      ["free_cuts_redeemed", "free_cuts"],
      0
    );

    return NextResponse.json({
      customer: {
        id: customerId,
        full_name: fullName,
        phone_e164: phoneE164,
        segment,
      },
      card: {
        id: firstString(sourceCard, ["id"], qrToken),
        customer_id: customerId,
        qr_token: qrToken,
        stamps_count: stampsCount,
        stamps_goal: stampsGoal > 0 ? stampsGoal : 8,
        free_cuts_redeemed: freeCutsRedeemed,
      },
    });
  } catch (err) {
    console.error("Error in /api/me:", err);
    return NextResponse.json(
      { error: "No se pudo consultar la tarjeta." },
      { status: 500 }
    );
  }
}