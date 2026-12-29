import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Panel EC Studio — Escáner QR",
  manifest: "/staff-manifest.json",
  appleWebApp: {
    capable: true,
    title: "EC Staff",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
};

export default function StaffScanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
