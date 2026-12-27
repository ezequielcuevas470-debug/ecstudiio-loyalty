"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface Customer {
  id: string;
  full_name: string;
  phone_e164: string;
  segment: "adult" | "kid";
}

interface LoyaltyCard {
  id: string;
  stamps_count: number;
  stamps_goal: number;
  rewards_redeemed: number;
}

export default function JoinLoyaltyPage() {
  const [fullName, setFullName] = useState("");
  const [phoneE164, setPhoneE164] = useState("+1809");
  const [segment, setSegment] = useState<"adult" | "kid">("adult");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [card, setCard] = useState<LoyaltyCard | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [qrToken, setQrToken] = useState<string>("");
  const [copied, setCopied] = useState(false);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/loyalty/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, phoneE164, segment }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al crear tarjeta");
      setCustomer(data.customer);
      setCard(data.card);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!card?.id) return;
    let active = true;

    async function refreshQr() {
      const res = await fetch(`/api/loyalty/qr?cardId=${card!.id}`);
      const data = await res.json();
      if (!res.ok || !active) return;
      setQrToken(data.token);
      setCopied(false);
      const url = await QRCode.toDataURL(data.token, {
        width: 240,
        margin: 1,
      });
      if (active) setQrDataUrl(url);
    }

    refreshQr();
    const interval = setInterval(refreshQr, 75_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [card?.id]);

  async function handleCopyToken() {
    if (!qrToken) return;
    try {
      await navigator.clipboard.writeText(qrToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar el token");
    }
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-amber-500/30 bg-neutral-900 p-6">
        <div className="text-center space-y-1">
          <p className="text-xs uppercase tracking-[0.25em] text-amber-400">
            EC Studio Barbershop
          </p>
          <h1 className="text-2xl font-bold">Tarjeta de Fidelidad</h1>
          <p className="text-sm text-neutral-400">8 sellos para corte gratis</p>
        </div>

        {!card ? (
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block text-sm text-neutral-300 mb-1">
                Nombre completo
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. Carlos Pérez"
                className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm text-neutral-300 mb-1">
                WhatsApp (E.164)
              </label>
              <input
                required
                value={phoneE164}
                onChange={(e) => setPhoneE164(e.target.value)}
                placeholder="+18095550101"
                className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm text-neutral-300 mb-1">
                Tipo de corte
              </label>
              <select
                value={segment}
                onChange={(e) => setSegment(e.target.value as "adult" | "kid")}
                className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm"
              >
                <option value="adult">Adulto (RD$500)</option>
                <option value="kid">Niño (RD$300)</option>
              </select>
            </div>

            {error && <p className="text-sm text-red-400">{error}</p>}

            <button
              disabled={loading}
              className="w-full rounded-lg bg-amber-500 text-neutral-950 font-semibold py-2.5 hover:bg-amber-400 disabled:opacity-50"
            >
              {loading ? "Activando..." : "Activar mi tarjeta"}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">{customer?.full_name}</span>
              <span className="text-amber-400 font-semibold">
                {card.stamps_count}/{card.stamps_goal} SELLOS
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {Array.from({ length: card.stamps_goal }).map((_, idx) => {
                const filled = idx < card.stamps_count;
                return (
                  <div
                    key={idx}
                    className={`h-14 rounded-full border flex items-center justify-center text-xs font-bold ${
                      filled
                        ? "border-amber-400 bg-amber-500/20 text-amber-300"
                        : "border-dashed border-neutral-600 text-neutral-500"
                    }`}
                  >
                    {filled ? "★" : idx + 1}
                  </div>
                );
              })}
            </div>

            {qrDataUrl && (
              <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-4 text-neutral-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="QR de fidelidad"
                  className="w-48 h-48"
                />
                <p className="text-xs font-medium">
                  Muestra este QR en caja para sumar sello
                </p>
                <button
                  type="button"
                  onClick={handleCopyToken}
                  className="rounded-md bg-neutral-900 px-3 py-1.5 text-[11px] font-semibold text-amber-400 hover:bg-neutral-800"
                >
                  {copied ? "¡Token copiado!" : "Copiar token QR"}
                </button>
              </div>
            )}

            <p className="text-xs text-center text-neutral-400">
              Cortes gratis canjeados: {card.rewards_redeemed}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}