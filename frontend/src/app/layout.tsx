import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeHeader } from "@/components/home-header";
import "./globals.css";

export const metadata: Metadata = {
  title: "Angel Acessórios | Detalhes que contam histórias",
  description: "Joias e acessórios escolhidos para iluminar seus momentos.",
};

function PublicHeaderFallback() {
  return (
    <div className="public-header-shell public-header-shell--fallback" aria-hidden="true">
      <div className="home-header__inner" />
    </div>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <Suspense fallback={<PublicHeaderFallback />}>
          <HomeHeader />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
