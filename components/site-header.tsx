import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { editionClass } from "@/lib/edition";
import { cn } from "@/lib/utils";

export type SitePage = "home" | "relay" | "watch";

const PAGES: { page: SitePage; path: string; label: string }[] = [
  { page: "home", path: "/", label: "Countdown" },
  { page: "relay", path: "/road-to", label: "The Relay" },
  { page: "watch", path: "/watch", label: "Viewing room" },
];

/**
 * The one header the public pages share: the edition's tag (home), the three pages, and the
 * channel. No directive, so server pages and client boards render the same markup. `query` is a
 * preview's `at=&speed=` query, carried by every internal link so a preview stays a preview.
 */
export function SiteHeader({ year, current, query, className }: {
  year: number;
  current?: SitePage;
  query?: string;
  className?: string;
}) {
  const href = (path: string) => (query ? `${path}?${query}` : path);
  return (
    <header className={cn(editionClass(year), "w-full border-b", className)}>
      <div className="mx-auto flex w-[min(100%-3rem,100rem)] flex-wrap items-center justify-between gap-x-8 gap-y-2 py-4">
        {/* No prefetch of the page already on screen: it would be a wasted request (and, on home, one more
            refresh of the page the dial's retry logic counts). */}
        <Link href={href("/")} prefetch={current === "home" ? false : undefined} className="font-display text-2xl font-extrabold tracking-tight">
          #{year}<span className="text-(--edition-strong)">Live</span>
        </Link>
        <nav aria-label="Site" className="-mx-2 flex flex-wrap items-center text-sm">
          {PAGES.map((item) => (
            <Link
              key={item.page}
              href={href(item.path)}
              prefetch={item.page === current ? false : undefined}
              aria-current={item.page === current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center px-2 underline-offset-[6px] transition-colors hover:text-foreground hover:underline",
                item.page === current
                  ? "font-semibold text-foreground underline decoration-(--edition) decoration-2"
                  : "text-muted-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
          <a
            href="https://www.twitch.tv/vanderfondi"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 px-2 text-muted-foreground underline-offset-[6px] transition-colors hover:text-foreground hover:underline"
          >
            <span className="sr-only">vanderfondi on </span>Twitch
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </nav>
      </div>
    </header>
  );
}
