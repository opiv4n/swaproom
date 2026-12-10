import type { Metadata, Viewport } from "next";
import { Bangers, Geist, Geist_Mono, Instrument_Serif, Press_Start_2P } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const pixel = Press_Start_2P({ variable: "--font-pixel", weight: "400", subsets: ["latin"] });
const comic = Bangers({ variable: "--font-comic", weight: "400", subsets: ["latin"] });
const serif = Instrument_Serif({ variable: "--font-serif", weight: "400", style: ["normal", "italic"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SupaSwap · Your vibe, as a card. Swap with anyone in the room",
  description:
    "Drop a 10-second card, see who's here live, and swap contacts in one tap. No sign-up. Built at Supabase Builder Day Toronto.",
};

export const viewport: Viewport = {
  themeColor: "#09090B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${pixel.variable} ${comic.variable} ${serif.variable} antialiased`}>
      <body className="min-h-[100dvh] font-sans">{children}</body>
    </html>
  );
}
