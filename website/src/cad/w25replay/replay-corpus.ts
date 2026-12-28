/**
 * Vlna 25 kolo 6 (stopa replay, P0 ver5): korpus determinismu přehrání deníku pro KAŽDÝ příkaz tabulky AGENT_COMMANDS.
 *
 * Pro každý řádek tabulky se vezme první parsovatelná ukázka z návodu (command-examples.ts) a provedou se dva „procesy“
 * (fresh-session.ts – čerstvý graf modulů, přenáší se jen relace jako `mncad run --resume`):
 *   běh A: hotová syntetická deska se zakázkou, zadáním a výkresem + `sdílet výkres` (místní úložiště) + PŘÍKAZ + `předat step`;
 *   běh B: jen `předat step` (o tři dny později – čas nesmí změnit výsledek).
 * Stav předání, původ, hlavička J (verified, open, origin) a štítek STEP se mezi A a B nesmí změnit. Seznam příkazů se bere
 * programově – nový příkaz bez ukázky / s nedeterministickým přehráním korpus shodí.
 */
import v8 from "node:v8";
import vm from "node:vm";
import { expect, vi } from "vitest";
import { engine, type Engine } from "./fresh-session";
import { rowExamples, type RowExample } from "./command-examples";
import { noteBug } from "../w28hlaseni/quiet";

export const BASE = ['zakázka začít model "Deska"', 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', 'nový díl "Deska"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat"].join("\n");

/** verdikt předání: stav, původ a počet otevřených bodů z řádku `= L… value … state=… open=… origin=…`, původ v J, štítek STEP */
export type Verdict = { state: string; origin: string; open: string; jOrigin: string; step: string };

const pick = (re: RegExp, s: string) => re.exec(s)?.[1] ?? "-";

export function verdictOf(out: string, step: Uint8Array | null, E: Engine): Verdict {
  const v = [...out.matchAll(/^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/gm)].pop();
  const j = /^J .*$/m.exec(out)?.[0] ?? "";
  return { state: v?.[1] ?? "-", origin: v?.[2] ?? "-", open: v ? pick(/ open=(\d+)/, v[0]) : "-", jOrigin: pick(/origin=(\S+)/, j), step: step ? (E.stepOriginOf(step)?.kind ?? "bez štítku") : "-" };
}

const stepOf = (h: ReturnType<Engine["host"]>): Uint8Array | null => [...h.files.files.values()].filter((f) => f.file.format === "step").pop()?.data ?? null;

export type CaseResult = { head: string; example: string; a: Verdict; b: Verdict; outA: string; outB: string };

/** základ (deska se zakázkou a výkresem) jako bajty relace */
export async function baseSession(share: string): Promise<Uint8Array> {
  const E = await engine(true);
  const ws = E.newWorkspace();
  const out = E.formatRun(await E.runReport(ws, BASE, E.host({ share })), { protocol: "full" });
  expect(out, out).not.toMatch(/^✗ /m);
  return ws.save();
}

/** běh A (příkaz) a běh B (jen předat, o tři dny později) v oddělených „procesech“ */
export async function runCase0(base: Uint8Array, share: string, script: string, opts: { laterDays?: number } = {}): Promise<{ a: Verdict; b: Verdict; outA: string; outB: string }> {
  const A = await engine(true);
  const wsA = A.loadWorkspace(base);
  const hA = A.host({ share });
  const outA = A.formatRun(await A.runReport(wsA, `sdílet výkres\n${script}\npředat step`, hA), { protocol: "full" });
  const a = verdictOf(outA, stepOf(hA), A);
  const bytes = wsA.save();
  const B = await engine(true);
  const later = opts.laterDays ?? 3;
  if (later) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + later * 86_400_000);
  }
  try {
    const wsB = B.loadWorkspace(bytes);
    const hB = B.host({ share });
    const outB = B.formatRun(await B.runReport(wsB, "předat step", hB), { protocol: "full" });
    return { a, b: verdictOf(outB, stepOf(hB), B), outA, outB };
  } finally {
    if (later) vi.useRealTimers();
  }
}

export async function runCase(base: Uint8Array, share: string, script: string, opts: { laterDays?: number } = {}) {
  const r = await runCase0(base, share, script, opts);
  collect();
  return r;
}

export const rows = (): RowExample[] => rowExamples();

/** řádky tabulky rozdělené do `parts` dílů (soubory testu běží souběžně) */
export const rowsPart = (part: number, parts: number): RowExample[] => rows().filter((_, i) => i % parts === part);

export const keyOf = (v: Verdict) => `${v.state} open=${v.open} origin=${v.origin} · J origin=${v.jOrigin} · STEP ${v.step}`;

/** úklid paměti mezi případy (každý případ = dva čerstvé grafy modulů; bez vynuceného úklidu roste RSS do GB) */
export function collect(): void {
  try {
    const g = (globalThis as { gc?: () => void }).gc ?? (() => {
      v8.setFlagsFromString("--expose-gc");
      return vm.runInNewContext("gc") as () => void;
    })();
    (globalThis as { gc?: () => void }).gc = g;
    g();
  } catch (bug0) {
    noteBug(bug0, "replay-corpus.collect");
    /* bez úklidu – jen vyšší paměť */
  }
}
