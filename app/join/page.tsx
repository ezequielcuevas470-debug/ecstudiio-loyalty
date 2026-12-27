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