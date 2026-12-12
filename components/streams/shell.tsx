import Link from "next/link";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/site-header";
import { editionClass } from "@/lib/edition";
import styles from "./surface.module.css";

/**
 * The frame of the viewing room and the admin. The room is public: it gets the site's shared header
 * and nothing about the admin. The admin keeps its own small navigation. `query` is a preview's
 * `at=&speed=` query, carried by the room's links.
 */
export function StreamShell({ title, description, children, admin = false, wide = false, year, query }: {
  title: string; description: string; children: ReactNode; admin?: boolean; wide?: boolean;
  /** The edition on show: the header's tag and the accent. Admin pages leave it out. */
  year?: number;
  query?: string;
}) {
  const main = (
    <main className={`${wide ? `${styles.surface} ${styles.wide}` : styles.surface}${year ? ` ${editionClass(year)}` : ""}`}>
      {admin && <nav className={styles.nav} aria-label="Admin navigation">
        <Link href="/road-to">Back to the relay</Link>
        <div className={styles.navGroup}>
          <Link href="/watch">Viewing room</Link>
          <Link href="/admin">Schedule manager</Link>
        </div>
      </nav>}
      <header className={styles.intro}><h1>{title}</h1><p>{description}</p></header>
      {children}
    </main>
  );
  if (admin || year === undefined) return main;
  // The room is always dark, whatever the site theme: it dims around the picture.
  return <div className="dark flex flex-1 flex-col bg-background text-foreground [color-scheme:dark]">
    <SiteHeader year={year} current="watch" query={query} />{main}
  </div>;
}
