import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/NavBar";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "membench | 90-Day Agent Memory Benchmark Harness",
    template: "%s | membench",
  },
  description:
    "Deterministic longitudinal benchmark comparing Naive Vector RAG, Rolling Summary, Overwrite KV, and Bitemporal Hybrid Graph memory engines across 90-day mutation timelines.",
  openGraph: {
    title: "membench | 90-Day Agent Memory Benchmark Harness",
    description:
      "Measure Belief Update Accuracy (BUA), Stale Fact Ghosting Rate (SFGR), Point-in-Time Fidelity (PTF), and abstention calibration across 4 real memory engines.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#081014",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh flex flex-col bg-[#081014] text-[#F1F5F9]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#14B8A6] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#081014]"
        >
          Skip to main content
        </a>
        <NavBar />
        <main
          id="main-content"
          className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7"
        >
          {children}
        </main>
        <footer className="border-t border-[#1B2C35] mt-10">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#8FA8B5]">
            <p className="m-0">
              membench stateless core: 4 in-memory engines executed deterministically in-browser and via Node CLI.
            </p>
            <p className="m-0 font-mono-num">
              Zero DB · Zero LLM keys · JUnit XML / CSV / JSONL
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
