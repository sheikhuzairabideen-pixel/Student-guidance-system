import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Lora } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  weight: ["500", "600"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "KU Compass — Student Guidance",
    template: "%s · KU Compass",
  },
  description:
    "Grounded answers from the University of Karachi Student Handbook 2026, with walking directions to the right office.",
  applicationName: "KU Compass",
  keywords: [
    "University of Karachi",
    "student handbook",
    "campus navigation",
    "student guidance",
    "KU Compass",
  ],
  openGraph: {
    title: "KU Compass — Student Guidance",
    description:
      "Ask about KU policies, then get walking directions to the office that handles it.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f6b3f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${lora.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-base text-ink antialiased">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
