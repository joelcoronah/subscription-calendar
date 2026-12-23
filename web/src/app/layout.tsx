import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: "Calendario de suscripciones",
  description: "Qué suscripciones se cobran cada día, cuánto suman al mes y qué viene después.",
};

export const viewport: Viewport = { themeColor: "#f1bfc9" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
