import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Montserrat, Playfair_Display } from "next/font/google";
import { event } from "@/lib/event";
import "./globals.css";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
});

// Stand-in for the PSD's "1FTV HF Gesco" on LED wish titles (see --font-wish-title).
const montserrat = Montserrat({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["700", "800", "900"],
  variable: "--font-montserrat",
});

const playfair = Playfair_Display({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-display",
});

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
      className={`${beVietnam.variable} ${playfair.variable} ${montserrat.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-ink font-sans text-cream">{children}</body>
    </html>
  );
}
