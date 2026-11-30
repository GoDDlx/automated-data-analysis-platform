import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "InsightForge — Automated Data Analysis Platform",
    template: "%s · InsightForge",
  },
  description:
    "Upload CSV or Excel data and get instant profiling, cleaning, statistics, machine-learning models and plain-language insights — built as a final-year computer science project.",
  applicationName: "InsightForge",
  keywords: ["data analysis", "csv analytics", "statistics", "k-means", "regression", "data cleaning"],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-ink-900 text-mist-100 antialiased">{children}</body>
    </html>
  );
}
