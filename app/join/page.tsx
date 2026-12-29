"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "ec_loyalty_token";

type JoinResponse = {
  customer?: {
    id?: string;
    full_name?: string;
    phone_e164?: string;
    segment?: "adult" | "kid";
  };
  card?: {
    id?: string;
    customer_id?: string;
    stamps_count?: number;
    stamps_goal?: number;
    free_cuts_redeemed?: number;
    qr_token?: string;
  };
  error?: string;
};

type CardState = {
  qrToken: string;
  customerName: string;
  stamps: number;
  goal: number;
  freeCuts: number;
  qrImageUrl: string;
};

function readSavedToken(): string {
  if (typeof window === "undefined") return "";
  const fromStorage = window.localStorage.getItem(STORAGE_KEY)?.trim();
  if (fromStorage) return fromStorage;

  const cookieMatch = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${STORAGE_KEY}=`));
  if (!cookieMatch) return "";

  try {
    return decodeURIComponent(cookieMatch.split("=")[1] || "").trim();
  } catch {
    return "";
  }
}

function persistToken(token: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, token);
  document.cookie = `${STORAGE_KEY}=${encodeURIComponent(
    token
  )}; path=/; max-age=31536000; SameSite=Lax`;
}

function clearSavedToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
  document.cookie = `${STORAGE_KEY}=; path=/; max-age=0; SameSite=Lax`;
}

function buildCardState(data: JoinResponse, fallbackName = ""): CardState | null {
  const token =
    data.card?.qr_token || data.card?.id || data.customer?.id || "";
  if (!token) return null;

  const customerName =
    data.customer?.full_name || fallbackName.trim() || "Cliente EC Studio";
  const goalRaw = Number(data.card?.stamps_goal ?? 8);
  const goal = Number.isFinite(goalRaw) && goalRaw > 0 ? goalRaw : 8;
  const stampsRaw = Number(data.card?.stamps_count ?? 0);
  const stamps = Number.isFinite(stampsRaw)
    ? Math.max(0, Math.min(goal, stampsRaw))
    : 0;
  const freeCutsRaw = Number(data.card?.free_cuts_redeemed ?? 0);
  const freeCuts = Number.isFinite(freeCutsRaw) ? freeCutsRaw : 0;

  return {
    qrToken: token,
    customerName,
    stamps,
    goal,
    freeCuts,
    qrImageUrl: `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
      token
    )}`,
  };
}

export default function JoinPage() {
  const [fullName, setFullName] = useState("");
  const [phoneE164, setPhoneE164] = useState("+1849");
  const [segment, setSegment] = useState<"adult" | "kid">("adult");
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [logoMissing, setLogoMissing] = useState(false);
  const [card, setCard] = useState<CardState | null>(null);

  useEffect(() => {
    const savedToken = readSavedToken();
    if (!savedToken) {
      setRestoring(false);
      return;
    }

    let active = true;

    fetch(`/api/me?token=${encodeURIComponent(savedToken)}`)
      .then(async (res) => {
        if (res.status === 404 || res.status === 400) {
          return { invalid: true as const };
        }
        if (!res.ok) return null;
        const json = (await res.json()) as JoinResponse;
        return { invalid: false as const, data: json };
      })
      .then((result) => {
        if (!active || !result) return;
        if (result.invalid) {
          clearSavedToken();
          return;
        }
        const restored = buildCardState(result.data);
        if (restored) {
          setCard(restored);
        }
      })
      .catch(() => {
        // Si falla la red, no borramos el token para reintentar luego.
      })
      .finally(() => {
        if (active) setRestoring(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !phoneE164.trim()) {
      setError("Completa tu nombre y número de teléfono.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/loyalty/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phoneE164: phoneE164.replace(/\s+/g, ""),
          segment,
        }),
      });

      const rawText = await res.text();
      let data: JoinResponse = {};
      try {
        data = rawText ? (JSON.parse(rawText) as JoinResponse) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        throw new Error(
          data.error || `Error ${res.status} al activar tu tarjeta.`
        );
      }

      const nextCard = buildCardState(data, fullName);
      if (!nextCard) {
        throw new Error(
          "El servidor no devolvió un identificador de tarjeta válido."
        );
      }

      persistToken(nextCard.qrToken);
      setCard(nextCard);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo conectar con el servidor."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyToken = async () => {
    if (!card?.qrToken) return;
    try {
      await navigator.clipboard.writeText(card.qrToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar el token automáticamente.");
    }
  };

  const handleSwitchAccount = () => {
    clearSavedToken();
    setCard(null);
    setError(null);
    setCopied(false);
  };

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-[#121212] p-6 shadow-2xl">
        {!logoMissing && (
          <img
            src="/logo-vip.png"
            alt="EC Studio Barbershop"
            onError={() => setLogoMissing(true)}
            className="w-20 h-20 mx-auto mb-3 rounded-full object-contain border border-amber-500/30 bg-black"
          />
        )}

        <p className="text-center text-xs font-semibold tracking-[0.2em] text-amber-400 uppercase">
          EC Studio Barbershop · Tu estilo, tu firma
        </p>
        <h1 className="text-center text-2xl font-bold mt-1">
          Tarjeta de Fidelidad VIP
        </h1>
        <p className="text-center text-sm text-zinc-400 mt-1 mb-6">
          8 sellos para corte gratis
        </p>

        {restoring ? (
          <div className="py-10 text-center text-sm text-zinc-400">
            Recuperando tu tarjeta...
          </div>
        ) : !card ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-zinc-300 mb-1">Nombre</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. Julio"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm text-zinc-300 mb-1">
                WhatsApp (formato internacional)
              </label>
              <input
                type="tel"
                value={phoneE164}
                onChange={(e) => setPhoneE164(e.target.value)}
                placeholder="+18492844395"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm text-zinc-300 mb-1">
                Servicio frecuente
              </label>
              <select
                value={segment}
                onChange={(e) =>
                  setSegment(e.target.value === "kid" ? "kid" : "adult")
                }
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white focus:border-amber-400 focus:outline-none"
              >
                <option value="adult">Corte Adulto (RD$500)</option>
                <option value="kid">Corte Niño (RD$300)</option>
              </select>
            </div>

            {error && (
              <p className="text-sm rounded-lg px-3 py-2 bg-red-500/10 text-red-400 border border-red-500/30">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-amber-500 py-3 font-bold text-black hover:bg-amber-400 transition disabled:opacity-50"
            >
              {loading ? "Activando..." : "Activar mi tarjeta"}
            </button>
          </form>
        ) : (
          <div>
            <div className="flex items-center justify-between text-sm font-semibold mb-4">
              <span className="text-white">{card.customerName}</span>
              <span className="text-amber-400">
                {card.stamps}/{card.goal} SELLOS
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2.5 mb-5 justify-items-center">
              {Array.from({ length: card.goal }, (_, idx) => {
                const stampNum = idx + 1;
                const filled = stampNum <= card.stamps;
                return (
                  <div
                    key={stampNum}
                    className={`w-12 h-12 rounded-full border border-dashed flex items-center justify-center text-sm font-semibold ${
                      filled
                        ? "border-amber-400 bg-amber-500/20 text-amber-300"
                        : "border-zinc-700 bg-zinc-900/60 text-zinc-500"
                    }`}
                  >
                    {stampNum}
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl bg-white p-4 flex flex-col items-center text-black">
              <img
                src={card.qrImageUrl}
                alt="QR de tarjeta de fidelidad"
                className="w-52 h-52 object-contain"
              />
              <p className="text-xs text-zinc-700 mt-2">
                Muestra este QR en caja para sumar sello
              </p>
              <button
                type="button"
                onClick={handleCopyToken}
                className="mt-3 rounded-lg bg-[#141414] px-4 py-2 text-xs font-semibold text-amber-400 hover:bg-zinc-800 transition"
              >
                {copied ? "¡Token copiado!" : "Copiar token QR"}
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <a
                href={`/api/wallet/google/${encodeURIComponent(
                  card.qrToken
                )}?name=${encodeURIComponent(
                  card.customerName || "Cliente EC Studio"
                )}&stamps=${encodeURIComponent(String(card.stamps ?? 0))}`}
                className="w-full rounded-xl bg-white py-2.5 text-center text-sm font-semibold text-black hover:bg-zinc-200 transition"
              >
                Añadir a Google Wallet
              </a>
              <a
                href={`/api/wallet/apple/${encodeURIComponent(card.qrToken)}`}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-center text-sm font-semibold text-white hover:bg-zinc-800 transition"
              >
                Añadir a Apple Wallet
              </a>
            </div>

            <p className="text-center text-xs text-zinc-400 mt-4">
              Cortes gratis canjeados: {card.freeCuts}
            </p>

            <button
              type="button"
              onClick={handleSwitchAccount}
              className="mt-3 w-full text-center text-xs text-zinc-500 hover:text-zinc-300 transition"
            >
              Cambiar de tarjeta o registrar otro número
            </button>
          </div>
        )}
      </div>
    </main>
  );
}