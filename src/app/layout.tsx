import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Drobe — wardrobe scanner",
  description: "Scan your clothes and build work-appropriate outfits.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Drobe", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1a1a1a",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper text-ink">
        <header className="sticky top-0 z-10 border-b border-black/10 bg-paper/90 backdrop-blur">
          <nav className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-lg font-bold tracking-tight">
              Drobe
            </Link>
            <div className="flex items-center gap-1 text-sm">
              <Link
                href="/"
                className="rounded-full px-3 py-1.5 hover:bg-black/5"
              >
                Wardrobe
              </Link>
              <Link
                href="/outfit"
                className="rounded-full px-3 py-1.5 hover:bg-black/5"
              >
                Outfits
              </Link>
              <Link
                href="/add"
                className="rounded-full bg-ink px-3 py-1.5 font-medium text-paper hover:opacity-90"
              >
                + Add
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-2xl px-4 py-5">{children}</main>
      </body>
    </html>
  );
}
