import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Geist_Mono, Instrument_Serif, Nunito, Silkscreen } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { AuthStatusProvider } from "@/components/account/auth-status-provider";
import { MotionSync } from "@/components/layout/motion-sync";
import { RouteTransition } from "@/components/layout/route-transition";
import { SiteHeader } from "@/components/layout/site-header";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { authStatus } from "@/lib/auth-status";
import { motionBootScript } from "@/lib/motion";
import { THEME_STORAGE_KEY } from "@/lib/settings";
import { site } from "@/lib/site";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const silkscreen = Silkscreen({
  variable: "--font-silkscreen",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    siteName: site.name,
    title: site.title,
    description: site.description,
    locale: "en",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description: site.description,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfaf6" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1116" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${nunito.variable} ${instrumentSerif.variable} ${silkscreen.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Script id="bp-motion" strategy="beforeInteractive">
          {motionBootScript}
        </Script>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          storageKey={THEME_STORAGE_KEY}
        >
          <AuthStatusProvider value={authStatus()}>
          <TooltipProvider>
            <SiteHeader />
            <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
              {children}
            </main>
            <SiteFooter />
            <RouteTransition />
            <MotionSync />
            <Toaster />
          </TooltipProvider>
          </AuthStatusProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
