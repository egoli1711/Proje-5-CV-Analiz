import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CV INTELLIGENCE — Yapay Zekâ Destekli Kariyer ve CV Analiz Platformu",
  description:
    "Türkçe CV ayrıştırma, kanıta dayalı kariyer analizi, canlı iş piyasası araştırması, beceri boşluğu eşleştirme ve kurumsal A4 PDF rapor üretimi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className={`${inter.variable} ${plusJakarta.variable}`}>
      <body className="font-sans antialiased bg-surface-canvas text-navy min-h-screen">
        {children}
      </body>
    </html>
  );
}
