"use client";

import Link from "next/link";

/**
 * A public page failed to render. Says so plainly, offers a retry and the way out to the broadcast
 * itself, which does not depend on this site. The error's details stay in the server log
 * (instrumentation.ts); only its digest is shown, so a report can be matched to the log line.
 */
export default function PageError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto flex w-[min(100%-3rem,48rem)] flex-1 flex-col justify-center gap-6 py-16">
      <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">Something went wrong</p>
      <h1 className="font-display text-5xl font-extrabold tracking-tight uppercase sm:text-7xl">Missed a beat</h1>
      <p className="text-muted-foreground">
        This page could not be shown. Midnight keeps crossing either way: try again, or watch the broadcast on Twitch.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className="inline-flex min-h-11 items-center rounded-full border border-foreground bg-foreground px-5 text-sm font-semibold text-background hover:bg-foreground/85">
          Try again
        </button>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold hover:bg-muted">Go to the countdown</Link>
        <a href="https://www.twitch.tv/vanderfondi" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold hover:bg-muted">
          vanderfondi on Twitch
        </a>
      </div>
      {error.digest && <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>}
    </main>
  );
}
