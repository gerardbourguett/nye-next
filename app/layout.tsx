import type { Metadata, Viewport } from "next";
import { Archivo, Big_Shoulders } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/theme-provider";
import { editionTag } from "@/lib/edition";
import { requestEdition } from "@/lib/edition-server";
import { siteUrl } from "@/lib/site";

// Board type, city names, and all display numerals. The Google Fonts
// catalog available to this Next.js version consolidated the old separate
// "Big Shoulders Display" / "Big Shoulders Text" cuts into one variable
// family with an optical-size (opsz) axis, so the variable weight is
// requested here and pushed heavy (800/900) at display sizes in page.tsx.
const bigShoulders = Big_Shoulders({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-display",
});

// Spec lines, labels, body copy, and the countdown/clock digits — see
// page.tsx for why the digits live in Archivo rather than the display face.
const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-sans",
});

// Resolved per request so titles, previews and the brand tag follow the
// edition rollover in lib/edition.ts instead of a year frozen at build time.
export async function generateMetadata(): Promise<Metadata> {
  const year = await requestEdition();
  const tag = editionTag(year);
  return {
    // Relative canonical, Open Graph and image URLs resolve against this.
    metadataBase: siteUrl(),
    title: { default: tag, template: `%s | ${tag}` },
    description: `Midnight isn't a moment, it's a 26-hour relay. Watch every timezone cross into ${year} one by one and catch vanderfondi's live New Year's Eve broadcast at twitch.tv/vanderfondi.`,
    openGraph: {
      title: tag,
      description:
        "Follow midnight as it crosses the planet, timezone by timezone, and catch the hour's stream lineup from vanderfondi's live New Year's Eve broadcast.",
      siteName: tag,
      type: "website",
      locale: "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: tag,
      description: "Follow midnight as it crosses the planet, timezone by timezone, and catch the hour's stream lineup from vanderfondi's live New Year's Eve broadcast.",
    },
  };
}

// The browser's own chrome (address bar, task switcher) takes the page's ground in either theme.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0a09" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn(
        "h-full",
        "antialiased",
        bigShoulders.variable,
        archivo.variable,
        "font-sans",
      )}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
