"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

const SCANNER_ELEMENT_ID = "qr-reader";

export default function StaffScanPage() {
  const [token, setToken] = useState("");
  const [service, setService] = useState("Corte Adulto (RD$500)");
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;

    if (!instance) {
      if (mountedRef.current) setScanning(false);
      return;
    }

    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      await instance.clear();
    } catch {
      // Ignora errores si el stream ya se cerró
    } finally {
      if (mountedRef.current) setScanning(false);
    }
  }, []);

  const startScanner = async () => {
    if (startingRef.current || scannerRef.current) return;

    startingRef.current = true;
    setStatus(null);
    setScanning(true);

    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!mountedRef.current) return;

      const html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID);
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          const cleanToken = decodedText.trim();
          if (!cleanToken) return;

          if (mountedRef.current) {
            setToken(cleanToken);
            setStatus({ type: "ok", text: "QR leído. Presiona +1 Sello para confirmar." });
          }
          await stopScanner();
        },
        () => {}
      );
    } catch (err) {
      await stopScanner();
      if (mountedRef.current) {
        setStatus({
          type: "error",
          text: err instanceof Error ? err.message : "No se pudo abrir la cámara.",
        });
      }
    } finally {
      startingRef.current = false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void stopScanner();
    };
  }, [stopScanner]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanToken = token.trim();
    if (!cleanToken) {
      setStatus({ type: "error", text: "Escanea o pega un token QR primero." });
      return;
    }

    setLoading(true);
    setStatus(null);

    try {
      const res = await fetch("/api/loyalty/redeem-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: cleanToken, service }),
      });

      const rawText = await res.text();
      let data: { message?: string; error?: string } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        throw new Error(data.error || `Error ${res.status} al sumar el sello.`);
      }

      setStatus({
        type: "ok",
        text: data.message || "Sello sumado correctamente.",
      });
      setToken("");
    } catch (err) {
      setStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Error de conexión.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/20 bg-[#141414] p-6 shadow-xl">
        <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
          Panel EC Studio
        </p>
        <h1 className="text-2xl font-bold mt-1 mb-5">Sumar sello por QR</h1>

        <div className="mb-4">
          {!scanning ? (
            <button
              type="button"
              onClick={startScanner}
              className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 py-3 font-semibold text-amber-300 hover:bg-amber-500/20 transition"
            >
              Abrir cámara para escanear QR
            </button>
          ) : (
            <div className="space-y-3">
              <div
                id={SCANNER_ELEMENT_ID}
                className="w-full overflow-hidden rounded-xl border border-zinc-700"
              />
              <button
                type="button"
                onClick={() => void stopScanner()}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-800 py-2 text-sm text-zinc-200 hover:bg-zinc-700 transition"
              >
                Cerrar cámara
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-zinc-300 mb-1">Servicio cobrado</label>
            <select
              value={service}
              onChange={(e) => setService(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white focus:border-amber-400 focus:outline-none"
            >
              <option>Corte Adulto (RD$500)</option>
              <option>Corte Niño (RD$300)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm text-zinc-300 mb-1">Token del QR del cliente</label>
            <textarea
              rows={3}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Escanea el QR o pega aquí el código..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {status && (
            <p
              className={`text-sm rounded-lg px-3 py-2 ${
                status.type === "ok"
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                  : "bg-red-500/10 text-red-400 border border-red-500/30"
              }`}
            >
              {status.text}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 py-3 font-bold text-black hover:bg-emerald-400 transition disabled:opacity-50"
          >
            {loading ? "Sumando..." : "+1 Sello"}
          </button>
        </form>
      </div>
    </main>
  );
}