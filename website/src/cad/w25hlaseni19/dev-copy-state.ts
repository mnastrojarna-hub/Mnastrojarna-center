import { noteBug } from "../w28hlaseni/quiet";

/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-01 P0): pojistka „vývojová kopie“.
 *
 * Příčina úniku v kole 18: ruční zkouška spustila hák Stop z checkoutu repozitáře bez `MNCAD_REPORT_URL` a bez netguardu,
 * s jiným HOME než `start` → podpis snímku ve značce nesešel → `lockedReportTarget` odvodil adresu z prostředí →
 * VÝCHOZÍ skutečný příjem. Šest testovacích hlášení skončilo ve skutečné Supabase.
 *
 * Oprava v kódu (ne jen pokyn): CLI / MCP / hák spuštěný z checkoutu repozitáře (vedle souboru CLI nahoru leží
 * `scripts/netguard.mjs` + `src/cad/issue-report.ts`, viz dev-copy.ts) nebo pod vitestem NIKDY nepošle na výchozí příjem
 * – hlášení zůstane ve frontě s důvodem „vývojová kopie: skutečný příjem vypnut, nastav MNCAD_REPORT_URL“. Vlastní
 * `MNCAD_REPORT_URL` (jen loopback) funguje dál. Pravý uživatel (npx, stažený mncad.mjs) beze změny.
 *
 * Výjimka jen pro testy: pod vitestem s PODVRŽENÝM globálním fetch (vi.stubGlobal) se nic neblokuje – podvržený fetch
 * nikam nevede a testy odesílání („injektovaný fetch“) zůstávají beze změny. Mimo vitest se blokuje vždy.
 *
 * Izomorfní (bez Node API): stav nastaví CLI (`main`), čtou ho `nodeReportTarget`, `lockedReportTarget` a `submitCadIssue`.
 */

let reason: string | null = null;

/** nastaví / zruší stav vývojové kopie (CLI `main` při každém volání) */
export function setDevCopy(r: string | null): void {
  reason = r;
}

const NETGUARD = Symbol.for("mncad.netguard");

/** skutečný fetch Node (případně obalený netguardem), ne podvržený testem */
export function isRealFetch(f: unknown): boolean {
  if (typeof f !== "function") return false;
  if ((f as unknown as Record<symbol, unknown>)[NETGUARD]) return true;
  try {
    return /^(?:async\s+)?function fetch\s*\(/.test(Function.prototype.toString.call(f));
  } catch (bug0) {
    noteBug(bug0, "dev-copy-state.isRealFetch");
    return false;
  }
}

/** kód běží přímo uvnitř vitestu – ne podle proměnné prostředí: `VITEST=1` u uživatele hlášení nevypne (majitel 28. 12. 2026) */
export const underVitest = (): boolean => "__vitest_worker__" in globalThis;

/** důvod blokace výchozího příjmu, nebo null (pravý uživatel / podvržený fetch v testu) */
export function devCopyBlock(): string | null {
  if (!reason) return null;
  if (underVitest() && !isRealFetch(globalThis.fetch)) return null;
  return reason;
}

/** text důvodu ve frontě (stejný ve všech cestách; překlad přes tr volajícího) */
export const DEV_COPY_REASON = "vývojová kopie: skutečný příjem vypnut, nastav MNCAD_REPORT_URL";

/** cíl hlášení po pojistce: výchozí příjem z vývojové kopie → jen fronta s důvodem */
export function guardDefaultTarget<T extends { url: string | null; reason?: string }>(t: T, defaultUrl: string, say: (s: string) => string = (s) => s): T | { url: null; reason: string } {
  if (t.url !== null && t.url === defaultUrl && devCopyBlock()) return { url: null, reason: say(DEV_COPY_REASON) };
  return t;
}
