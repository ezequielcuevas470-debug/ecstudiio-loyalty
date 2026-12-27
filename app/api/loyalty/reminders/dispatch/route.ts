import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

interface ReminderRow {
  id: string;
  customer_id: string;
  template_name: string;
  scheduled_for: string;
  status: string;
}

interface CustomerRow {
  id: string;
  full_name: string;
  phone_e164: string;
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const expectedSecret = process.env.CRON_SECRET;

  if (!expectedSecret || authHeader !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    return NextResponse.json(
      { error: "Faltan WHATSAPP_ACCESS_TOKEN o WHATSAPP_PHONE_NUMBER_ID" },
      { status: 500 }
    );
  }

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const { data: pending, error: readErr } = await supabase
    .from("whatsapp_reminders")
    .select("id, customer_id, template_name, scheduled_for, status")
    .eq("status", "pending")
    .lte("scheduled_for", nowIso)
    .limit(25);

  if (readErr) {
    return NextResponse.json({ error: readErr.message }, { status: 500 });
  }

  const reminders = (pending ?? []) as ReminderRow[];
  if (reminders.length === 0) {
    return NextResponse.json({ ok: true, processed: 0 });
  }

  const customerIds = [...new Set(reminders.map((r) => r.customer_id))];
  const { data: customers } = await supabase
    .from("loyalty_customers")
    .select("id, full_name, phone_e164")
    .in("id", customerIds);

  const customerMap = new Map<string, CustomerRow>(
    ((customers ?? []) as CustomerRow[]).map((c) => [c.id, c])
  );

  let sent = 0;
  let failed = 0;

  for (const reminder of reminders) {
    const customer = customerMap.get(reminder.customer_id);
    if (!customer?.phone_e164) {
      await supabase
        .from("whatsapp_reminders")
        .update({ status: "failed" })
        .eq("id", reminder.id);
      failed += 1;
      continue;
    }

    const toDigits = customer.phone_e164.replace(/[^\d]/g, "");

    const waRes = await fetch(
      `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: toDigits,
          type: "template",
          template: {
            name: reminder.template_name,
            language: { code: "es" },
            components: [
              {
                type: "body",
                parameters: [{ type: "text", text: customer.full_name }],
              },
            ],
          },
        }),
      }
    );

    if (waRes.ok) {
      await supabase
        .from("whatsapp_reminders")
        .update({ status: "sent" })
        .eq("id", reminder.id);
      sent += 1;
    } else {
      await supabase
        .from("whatsapp_reminders")
        .update({ status: "failed" })
        .eq("id", reminder.id);
      failed += 1;
    }
  }

  return NextResponse.json({ ok: true, processed: reminders.length, sent, failed });
}