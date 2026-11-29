import type { JSX, ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import "@fontsource-variable/schibsted-grotesk/wght.css";
import "./globals.css";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "AirShift: shift your day to cleaner air",
  description:
    "Know when the air is safe to step out. AirShift reads the hourly smog forecast for your city and plans your family's day around it, with indoor air fixes, greener travel and the pollution each change saves.",
  applicationName: "AirShift",
  metadataBase: new URL("https://airshift-app.vercel.app"),
  keywords: ["air quality", "PM2.5", "smog", "AQI", "pollution", "Delhi smog", "AI assistant"],
  openGraph: {
    title: "AirShift: know when the air is safe to step out",
    description:
      "Live hourly smog forecast for your city, a cleaner plan for your family's day, and the pollution each change saves.",
    url: "/",
    siteName: "AirShift",
    type: "website",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: "AirShift", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#111513",
  width: "device-width",
  initialScale: 1,
};

/**
 * Pages render per request so Next.js can apply the CSP nonce set by the proxy to its inline
 * scripts; a statically prerendered page could not carry a per-request nonce.
 */
export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<JSX.Element> {
  await connection();
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <header className="sticky top-0 z-40 border-b border-line bg-page/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
            <Link href="/" className="flex items-center gap-2" aria-label="AirShift home">
              <Logo />
              <span className="text-xl font-bold tracking-tight">AirShift</span>
            </Link>
            <p className="hidden text-sm text-muted sm:block">
              Hourly smog forecast · AI explanations by Claude
            </p>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="focus:outline-none">
          {children}
        </main>
        <footer className="border-t border-line py-8">
          <div className="mx-auto grid max-w-6xl gap-2 px-5 text-sm text-muted">
            <p>
              Forecast data:{" "}
              <a className="underline" href="https://open-meteo.com/" rel="noopener noreferrer">
                Open-Meteo
              </a>{" "}
              (CAMS, CC BY 4.0). Place names:{" "}
              <a
                className="underline"
                href="https://www.openstreetmap.org/copyright"
                rel="noopener noreferrer"
              >
                OpenStreetMap contributors
              </a>
              . AirShift gives general guidance, not medical advice.
            </p>
            <p>Built by Vedant Manmath Idlgave for PromptWars Virtual. AI by Claude (Anthropic).</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
