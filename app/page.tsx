"use client";

import { useState } from "react";

export default function StaffScanPage() {
  const [token, setToken] = useState("");
  const [segment, setSegment] = useState<"adult" | "kid">("adult");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/loyalty/redeem-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), segment }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo sumar sello");
      setResult(
        data.rewardUnlocked
          ? "¡8/8 completado! Corte gratis desbloqueado y tarjeta reiniciada."
          : `Sello sumado. Progreso actual: ${data.card.stamps_count}/${data.card.stamps_goal}`
      );
      setToken("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al validar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-amber-400">
            Panel EC Studio
          </p>
          <h1 className="text-xl font-bold">Sumar sello por QR</h1>
        </div>

        <form onSubmit={handleRedeem} className="space-y-4">
          <div>
            <label className="block text-sm text-neutral-300 mb-1">
              Servicio cobrado
            </label>
            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value as "adult" | "kid")}
              className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm"
            >
              <option value="adult">Corte Adulto (RD$500)</option>
              <option value="kid">Corte Niño (RD$300)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm text-neutral-300 mb-1">
              Token del QR del cliente
            </label>
            <textarea
              required
              rows={3}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Pega aquí el código leído del QR..."
              className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-xs"
            />
          </div>

          <button
            disabled={loading}
            className="w-full rounded-lg bg-emerald-500 text-neutral-950 font-semibold py-2.5 hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Validando..." : "+1 Sello"}
          </button>
        </form>

        {result && <p className="text-sm text-emerald-400">{result}</p>}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </main>
  );
}