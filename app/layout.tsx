import type { Metadata, Viewport } from "next";
// Fonts are self-hosted from npm (Fontsource, OFL) so builds never fetch
// from Google. Each file has latin / latin-ext / vietnamese ranges; the
// browser only downloads the ranges a page uses. Families are wired up as
// CSS variables in globals.css.
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
// Stand-in for the PSD's "1FTV HF Gesco" on LED wish titles (see --font-wish-title).
import "@fontsource-variable/montserrat/wght.css";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/playfair-display/wght-italic.css";
import { event } from "@/lib/event";
import "./globals.css";

export const metadata: Metadata = {
  title: `${event.name} · ${event.title}`,
  description: event.pledge,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0b1b3f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className="h-full antialiased"
    >
      <body className="min-h-full bg-ink font-sans text-cream">{children}</body>
    </html>
  );
}
