import type { Metadata, Viewport } from "next";
import { Playfair_Display, Raleway, Source_Code_Pro } from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar";
import "./globals.css";

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: "normal",
  variable: "--font-playfair-display",
  display: "swap",
});

const playfairDisplayItalic = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: "italic",
  variable: "--font-playfair-display-italic",
  display: "swap",
  preload: false,
});

const raleway = Raleway({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-raleway",
  display: "swap",
});

const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-source-code-pro",
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: "Silvestre — Manual de Servicio",
  description:
    "Manual operativo y checklists diarios para tablets Android en modo horizontal.",
  manifest: "/manifest.webmanifest",
  robots: {
    index: false,
    follow: false,
  },
  appleWebApp: {
    capable: true,
    title: "Silvestre",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1A1816",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${playfairDisplay.variable} ${playfairDisplayItalic.variable} ${raleway.variable} ${sourceCodePro.variable}`}
    >
      <body className="min-h-screen bg-surface text-on-surface font-body flex flex-col">
        <ServiceWorkerRegistrar />
        <div data-slot="app-shell" className="flex flex-1 flex-col">
          {children}
        </div>
      </body>
    </html>
  );
}
