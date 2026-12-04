import type { Metadata, Viewport } from "next";
import { Spectral, IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import RegisterSW from "./RegisterSW";
import AvisoNovaVersao from "./AvisoNovaVersao";
import { buildNoAr } from "@/lib/versaoBuild";

const spectral = Spectral({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-spectral",
});

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "Quadrante — Movimento Campista",
  description: "Sistema de gestão de acampamentos",
  manifest: "/manifest.webmanifest",
  // o Safari do iPhone transforma datas e números em links por conta própria; isso muda o texto da página e quebra a
  // hidratação do React (erro #418), por exemplo nas datas da missão no formulário público de inscrição
  formatDetection: { telephone: false, date: false, address: false, email: false },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Quadrante",
  },
  icons: {
    icon: [
      { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#24405e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body
        className={`${spectral.variable} ${plexSans.variable} ${plexMono.variable} antialiased`}
      >
        {children}
        <RegisterSW />
        {buildNoAr() && <AvisoNovaVersao versao={buildNoAr()!} />}
      </body>
    </html>
  );
}
