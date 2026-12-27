"use client";

import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

const SCAN_COOLDOWN_MS = 2000;

export default function StaffScanPage() {
  const [token, setToken] = useState("");
  const [segment, setSegment] = useState<"adult" | "kid">("adult");
  const [loading, setLoading] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ value: string; timestamp: number }>({
    value: "",
    timestamp: 0,
  });
  const busyRef = useRef(false);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => (prev > 0.1 ? Number((prev - 0.1).toFixed(1)) : 0));
    }, 100);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  async function redeemToken(rawToken: string) {
    const clean = rawToken.trim();
    if (!clean || busyRef.current) return;

    if (clean.startsWith("data:image/")) {
      setError("Se leyó una imagen base64 en vez del token del QR.");
      return;
    }

    busyRef.current = true;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/loyalty/redeem-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: clean, segment }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo sumar sello");

      setResult(
        data.rewardUnlocked
          ? "¡8/8 completado! Corte gratis desbloqueado y tarjeta reiniciada."
          : `Sello sumado. Progreso actual: ${data.card.stamps_count}/${data.card.stamps_goal}`
      );
      setToken("");
      lastScannedRef.current = { value: clean, timestamp: Date.now() };
      setCooldownLeft(SCAN_COOLDOWN_MS / 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al validar");
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  async function startCamera() {
    setError(null);
    if (cameraOn) return;
    try {
      const qr = new Html5Qrcode("ec-qr-reader");
      scannerRef.current = qr;
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          const clean = decodedText.trim();
          if (!clean || clean.startsWith("data:image/")) return;
          if (!clean.includes(".")) return;

          const now = Date.now();
          const isSameInCooldown =
            clean === lastScannedRef.current.value &&
            now - lastScannedRef.current.timestamp < SCAN_COOLDOWN_MS;
          if (isSameInCooldown) return;

          lastScannedRef.current = { value: clean, timestamp: now };
          setToken(clean);
          void redeemToken(clean);
        },
        () => {}
      );
      setCameraOn(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo abrir la cámara. Usa HTTPS o pega el token manualmente."
      );
    }
  }

  async function stopCamera() {
    const qr = scannerRef.current;
    scannerRef.current = null;
    lastScannedRef.current = { value: "", timestamp: 0 };
    setCooldownLeft(0);
    setCameraOn(false);
    if (qr) {
      try {
        await qr.stop();
        await qr.clear();
      } catch {
        // Ignorar si ya estaba detenido
      }
    }
  }

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    const clean = token.trim();
    if (!clean) {
      setError("Pega o escanea un token QR antes de sumar el sello.");
      return;
    }
    await redeemToken(clean);
  }

  function handleClear() {
    setToken("");
    setError(null);
    setResult(null);
    lastScannedRef.current = { value: "", timestamp: 0 };
    setCooldownLeft(0);
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-400">
              EC Studio Barbershop
            </p>
            <h1 className="text-xl font-bold">Sumar sello por QR</h1>
          </div>
          {cooldownLeft > 0 && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
              Cooldown {cooldownLeft.toFixed(1)}s
            </span>
          )}
        </div>

        <div className="space-y-2">
          <div
            id="ec-qr-reader"
            className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950 min-h-[220px]"
          />
          <div className="flex gap-2">
            {!cameraOn ? (
              <button
                type="button"
                onClick={startCamera}
                className="flex-1 rounded-lg bg-amber-500 text-neutral-950 font-semibold py-2 text-sm hover:bg-amber-400"
              >
                Activar cámara
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="flex-1 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-200 font-semibold py-2 text-sm hover:bg-neutral-700"
              >
                Detener cámara
              </button>
            )}
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg bg-neutral-800 border border-neutral-700 px-3.5 py-2 text-sm font-medium text-neutral-200 hover:bg-neutral-700"
            >
              Limpiar
            </button>
          </div>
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
              Token del QR del cliente (respaldo manual)
            </label>
            <textarea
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