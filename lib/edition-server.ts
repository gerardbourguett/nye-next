import "server-only";
import { connection } from "next/server";
import { dialWindowStartUtc, editionYear } from "./edition";

/** The edition at request time; never prerendered with a build-time year. */
export async function requestEdition(): Promise<number> {
  await connection();
  return editionYear(Date.now());
}

/** Whether the request falls in the run-up to the wave of `year` (see `dialWindowStartUtc`); never prerendered. */
export async function requestInDialWindow(year: number): Promise<boolean> {
  await connection();
  return Date.now() >= dialWindowStartUtc(year);
}
