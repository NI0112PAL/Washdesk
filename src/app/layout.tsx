import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { LanguageProvider } from "@/components/providers/language-provider";
import { ToastProvider } from "@/components/ui/toast";
import { PwaRegister } from "@/components/pwa/pwa-register";
import { GlassMotion } from "@/components/layout/glass-motion";
import { LaundryCursor } from "@/components/ui/laundry-cursor";
import { Preloader } from "@/components/layout/preloader";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", weight: ["600", "700", "800"], display: "swap" });

export const metadata: Metadata = {
  title: "WashDesk — Laundry & Dry Cleaning Management",
  description:
    "Multi-store software for laundries and dry cleaners: fast billing, order tracking, payments, team roles and reports.",
  openGraph: { title: "WashDesk — Laundry · Dry Clean · Press", images: ["/og.png"] },
  applicationName: "WashDesk",
  appleWebApp: { capable: true, title: "WashDesk", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B1D38",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${outfit.variable}`}>
      <body className="antialiased font-sans">
        <Preloader />
        <PwaRegister />
        <GlassMotion />
        <LaundryCursor />
        <LanguageProvider>
          <ToastProvider>
            <AppProvider>{children}</AppProvider>
          </ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
