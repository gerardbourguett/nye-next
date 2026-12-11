import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "@/components/site-header";
import { editionClass } from "@/lib/edition";
import { requestEdition } from "@/lib/edition-server";
import { cn } from "@/lib/utils";

// Next marks every not-found response `noindex` itself.
export const metadata: Metadata = { title: "Lost between New Years" };

/**
 * Other New Years, described by the rule that sets each one rather than by computed dates: the
 * browser's and server's calendar data (ICU) disagree with the official Chinese and Hebrew dates in
 * some years, and this page should only say what is true.
 */
const NEW_YEARS: { name: string; where: string; when: string }[] = [
  { name: "Lunar New Year", where: "China and East and Southeast Asia", when: "Usually the second new moon after the winter solstice, between January 21 and February 20." },
  { name: "Nowruz", where: "Iran, Central Asia and beyond", when: "The moment of the March equinox, around March 20 or 21." },
  { name: "Nyepi", where: "Bali", when: "A day of silence after the new moon of March or early April: no lights, no travel, no noise." },
  { name: "Songkran", where: "Thailand, with Laos, Myanmar and Cambodia's own new years close by", when: "April 13 to 15." },
  { name: "Matariki", where: "Aotearoa New Zealand", when: "When the Pleiades rise again before dawn, in June or July." },
  { name: "Enkutatash", where: "Ethiopia", when: "September 11, or September 12 before a Gregorian leap year." },
  { name: "Rosh Hashanah", where: "Jewish communities worldwide", when: "1 Tishrei, in September or early October, from the evening before." },
  { name: "Islamic New Year", where: "Muslim communities worldwide", when: "1 Muharram, about eleven days earlier every year; the moon has the last word." },
];

export default async function NotFound() {
  const year = await requestEdition();
  return (
    <>
      <SiteHeader year={year} />
      <main className={cn(editionClass(year), "mx-auto flex w-[min(100%-3rem,64rem)] flex-1 flex-col gap-12 py-16")}>
        <header className="flex flex-col gap-4">
          <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">404 · Page not found</p>
          <h1 className="font-display text-6xl font-extrabold tracking-tight uppercase sm:text-8xl">
            Lost between <span className="text-(--edition-strong)">New Years</span>
          </h1>
          <p className="max-w-2xl text-balance text-muted-foreground">
            This page never crossed into any year. While you find your way, remember that January 1 is only one of the
            new years the planet celebrates.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/" className="inline-flex min-h-11 items-center rounded-full border border-foreground bg-foreground px-5 text-sm font-semibold text-background hover:bg-foreground/85">
              Count down to January 1, {year} →
            </Link>
            <Link href="/road-to" className="inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold hover:bg-muted">
              See the relay →
            </Link>
          </div>
        </header>

        <section aria-labelledby="other-new-years">
          <h2 id="other-new-years" className="mb-4 text-2xl font-semibold tracking-tight">Other New Years</h2>
          <ul className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2">
            {NEW_YEARS.map((item) => (
              <li key={item.name} className="flex flex-col gap-1 bg-background p-5">
                <span className="font-display text-3xl leading-none font-extrabold uppercase">{item.name}</span>
                <span className="text-sm text-muted-foreground">{item.where}</span>
                <span className="mt-2 text-sm">{item.when}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
