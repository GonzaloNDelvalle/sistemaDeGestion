import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { getBrand } from "@/lib/settings";
import { Splash } from "@/components/splash";
import { PwaRegister } from "@/components/pwa-register";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Sistema de gestión",
  description: "Stock, ventas, costos y ganancias",
  appleWebApp: { capable: true, title: "Gestión", statusBarStyle: "default" },
  icons: { apple: "/icons/180" },
};

export const viewport: Viewport = { themeColor: "#3d2105", viewportFit: "cover" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const brand = await getBrand(); // con caché: se invalida al guardar Ajustes
  return (
    <html lang="es" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col" style={{ "--brand": brand.primary, "--brand-2": brand.accent } as React.CSSProperties}>
        <PwaRegister />
        <Splash logoUrl={brand.logoUrl} name={brand.name} />
        <div className="bg" aria-hidden="true"><i /><i /><i /></div>
        {children}
      </body>
    </html>
  );
}
