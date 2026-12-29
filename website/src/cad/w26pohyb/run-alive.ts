/**
 * Vlna 26 N20-07: je běh ze záznamu opravdu mrtvý? PID platí jen ve svém prostoru procesů – dotaz z jiné relace (kontejner,
 * sandbox se sdílenou složkou) PID nevidí, i když běh počítá dál, a prohlásil ho za ukončený (falešné run.killed, a záznam
 * běžícího běhu navíc smazal). Ve stejném prostoru rozhoduje PID, v jiném čerstvost značky: běh ji zapisuje každé 2 s.
 */
import fs from "node:fs";
import os from "node:os";
import { noteBug } from "../w28hlaseni/quiet";

/** po tolika ms bez zápisu je běh z jiného prostoru procesů považovaný za ukončený (zápis je každé 2 s) */
export const STALE_MS = 90_000;

let tag: string | null = null;
/** prostor procesů, ve kterém PID něco znamená: počítač + jmenný prostor PID (Linux) */
export function pidSpace(): string {
  if (tag) return tag;
  let ns = "";
  try {
    ns = fs.readlinkSync("/proc/self/ns/pid");
  } catch (bug0) {
    noteBug(bug0, "run-alive.pidSpace");
    /* mimo Linux stačí počítač */
  }
  return (tag = `${os.hostname()}|${ns}`);
}

const pidAlive = (pid: number): boolean => {
  if (pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** běží ještě proces ze záznamu? `space` chybí u záznamů starší verze (stejný prostor jako dřív) */
export function runAlive(r: { pid: number; at: string; space?: string }, now = Date.now()): boolean {
  if (!r.space || r.space === pidSpace()) return pidAlive(r.pid);
  const at = Date.parse(r.at);
  return Number.isFinite(at) && now - at < STALE_MS;
}
