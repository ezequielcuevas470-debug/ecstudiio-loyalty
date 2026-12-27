import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "EC Studio Scan",
  manifest: "/staff-manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "EC Scan",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
};

export default function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}