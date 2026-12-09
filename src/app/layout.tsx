import type { Metadata, Viewport } from "next";
import { Noto_Sans_Tamil, Catamaran } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { Providers } from "@/components/Providers";

const tamil = Noto_Sans_Tamil({
  variable: "--font-tamil",
  subsets: ["tamil", "latin"],
  weight: ["400", "500", "600", "700"],
});

const display = Catamaran({
  variable: "--font-display-face",
  subsets: ["tamil", "latin"],
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  title: "வாங்கப்பாளையம் திருக்கோவில்",
  description: "நம் கோவில் · நம் ஊர் · நம் மக்கள் — Vangapalayam temple & village app",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0f4d3a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ta" className={`${tamil.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.svg" alt="" className="h-20 w-20 animate-pulse" />
            </div>
          }
        >
          <Providers>{children}</Providers>
        </Suspense>
      </body>
    </html>
  );
}
