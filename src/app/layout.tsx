import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TallyGuard",
  description: "Copiloto bancario académico de fraude y crédito",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX">
      <body>{children}</body>
    </html>
  );
}
