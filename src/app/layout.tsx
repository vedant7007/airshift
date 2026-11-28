import type { JSX, ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "AirShift: shift your day to cleaner air",
  description:
    "A GenAI air quality assistant for families in winter smog. Re-times your day around the live PM2.5 forecast, tailors indoor air hacks and low-emission choices, and shows exactly how much each change saves.",
  applicationName: "AirShift",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#161514",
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
        <header className="relative z-20 border-b border-line">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
            <Link href="/" className="flex items-center gap-2.5" aria-label="AirShift home">
              <Logo />
              <span className="display text-3xl">AirShift</span>
            </Link>
            <p className="eyebrow hidden sm:block">Live PM2.5 · AI coach · Sourced numbers</p>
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
              (CAMS, CC BY 4.0). AirShift gives general guidance, not medical advice.
            </p>
            <p>Built by Vedant Manmath Idlgave for PromptWars Virtual. AI by Claude (Anthropic).</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
