import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tarjeta de Fidelidad VIP | EC Studio Barbershop",
  description:
    "Acumula sellos en cada visita y reclama tu corte gratis. Tu estilo, tu firma.",
  openGraph: {
    title: "Tarjeta de Fidelidad VIP — EC Studio Barbershop",
    description:
      "Acumula sellos en cada visita y reclama tu corte gratis. Tu estilo, tu firma.",
    url: "https://ecstudiio.vercel.app/join",
    siteName: "EC Studio Barbershop",
    images: [
      {
        url: "https://ecstudiio.vercel.app/icon-512.png",
        width: 512,
        height: 512,
        alt: "EC Studio Barbershop VIP",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tarjeta de Fidelidad VIP — EC Studio Barbershop",
    description:
      "Acumula sellos en cada visita y reclama tu corte gratis.",
    images: ["https://ecstudiio.vercel.app/icon-512.png"],
  },
};

export default function JoinLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}