import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Calculadora de Atualização do Valor da Causa",
  description:
    "Atualização monetária (IPCA), juros (Selic / taxa legal), honorários e multa do art. 523, § 1º, do CPC — Lei 14.905/2024 e Tema 1.368/STJ.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-slate-100 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
