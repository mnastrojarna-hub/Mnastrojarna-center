/**
 * Vlna 25 kolo 10 (stopa msg2, ověření kola 9 V9-8 / V9-10): stav předávací zprávy vychází z hlavičky J.
 *
 *  - **Stav.** Zpráva nikdy neřekne HOTOVO, když J říká opak: HOTOVO jen při `verified=1` (cmd=ok, open=0, missing=0,
 *    těleso platné, export ok/none, odkaz ověřený/žádný). Chyba běhu (cmd=fail/stop), neplatné těleso, neúspěšný export
 *    nebo rozbitý odkaz = BLOKOVÁNO; ostatní (otevřené body, chybějící kóty, neověřený výstup / odkaz) = K POTVRZENÍ.
 *    Stav se jen zhoršuje, nikdy nezlepšuje; důvod stojí ve zprávě na řádku „Důvod stavu“.
 *  - **Výstupy.** Zpráva uvede každý soubor, který běh skutečně zapsal (i když běh skončil chybou – dřív „Výstupy: žádné“),
 *    a u každého, zda je ověřený (kontrola souboru / zpětné čtení výkresu R19). Výstup, který `předat` měl vytvořit a
 *    nevytvořil (PDF bez výkresu …), zpráva vyjmenuje i s důvodem.
 */
import { physicsReason } from "../w28pohyb/verdict-parts";
import { tr } from "../i18n";
import type { Entry, OutFile } from "../engine/protocol-types";

export type MsgState = "hotovo" | "k-potvrzeni" | "blokovano";

export type JFields = { verified: boolean; open: number; missing: number; cmd: string; solid: string; export: string; link: string; physics?: string };

/** řádek J (`J job=… verified=… open=… …`) → pole; null = řádek chybí / není J */
export function parseJ(j: string | null | undefined): JFields | null {
  if (!j || !/^J\s/.test(j)) return null;
  const kv = (k: string) => new RegExp(`\\b${k}=(\\S+)`).exec(j)?.[1];
  const num = (k: string) => {
    const v = Number(kv(k));
    return Number.isFinite(v) ? v : 0;
  };
  return { verified: kv("verified") === "1", open: num("open"), missing: num("missing"), cmd: kv("cmd") ?? "ok", solid: kv("solid") ?? "none", export: kv("export") ?? "none", link: kv("link") ?? "none", ...(kv("physics") ? { physics: kv("physics") } : {}) };
}

/** důvody, proč J nedovoluje HOTOVO: fatal = BLOKOVÁNO, soft = K POTVRZENÍ */
export function jReasons(f: JFields): { fatal: string[]; soft: string[] } {
  const fatal: string[] = [];
  const soft: string[] = [];
  if (f.cmd === "fail") fatal.push(tr("běh skončil chybou ✗ (J cmd=fail) – oprav řádky s ✗ a předat znovu"));
  else if (f.cmd === "stop") fatal.push(tr("běh byl zastaven (J cmd=stop) – dokonči ho a předat znovu"));
  if (f.solid === "invalid") fatal.push(tr("těleso je neplatné (J solid=invalid)"));
  if (f.export === "fail") fatal.push(tr("výstup neprošel kontrolou (J export=fail)"));
  if (f.link === "broken") fatal.push(tr("odkaz se jako příjemce neotevřel nebo ukazuje jiný stav (J link=broken)"));
  if (f.open > 0) soft.push(tr("otevřené body: {0} (J open={0})", f.open));
  if (f.missing > 0) soft.push(tr("chybějící kóty: {0} (J missing={0})", f.missing));
  if (f.solid === "unchecked") soft.push(tr("platnost tělesa neověřena (J solid=unchecked)"));
  if (f.export === "unchecked") soft.push(tr("výstup neověřen zpětným čtením (J export=unchecked)"));
  if (f.link === "unverified") soft.push(tr("odkaz neověřen jako příjemce (J link=unverified)"));
  const phys = physicsReason(f.physics);
  if (phys) soft.push(phys);
  return { fatal, soft };
}

const RANK: Record<MsgState, number> = { hotovo: 0, "k-potvrzeni": 1, blokovano: 2 };

/** stav zprávy = horší ze stavu předání a stavu podle J; `why` = důvody zhoršení (prázdné = beze změny) */
export function messageState(state: MsgState, j: string | null | undefined): { state: MsgState; why: string[] } {
  const f = parseJ(j);
  if (!f) return { state, why: [] };
  const { fatal, soft } = jReasons(f);
  const byJ: MsgState = fatal.length ? "blokovano" : soft.length || !f.verified ? "k-potvrzeni" : "hotovo";
  if (RANK[byJ] <= RANK[state]) return { state, why: [] };
  const why = byJ === "blokovano" ? fatal : soft.length ? soft : [tr("J verified=0")];
  return { state: byJ, why };
}

/** řádek „Důvod stavu“ (stav zhoršený podle J) */
export function stateWhyLine(from: MsgState, why: readonly string[]): string {
  const name = from === "hotovo" ? tr("HOTOVO") : from === "k-potvrzeni" ? tr("K POTVRZENÍ") : tr("BLOKOVÁNO");
  return tr("Důvod stavu: předání samo uvedlo {0}, ale hlavička J to nedokládá – {1}", name, why.join("; "));
}

/* ───────────────────────── výstupy ───────────────────────── */

const DRAWING = new Set(["pdf", "dxf", "dwg", "svg"]);

/** ověření zapsaného souboru: kontrola souboru, zpětné čtení výkresu (R19, ℹ drawing.output-verified); .mcad je projekt */
export function fileVerdict(f: OutFile, entries: readonly Entry[] | undefined): "ok" | "fail" | "unchecked" {
  if (f.check) return f.check.unchecked ? "unchecked" : f.check.ok ? "ok" : "fail";
  if (f.format === "mcad") return "ok";
  if (DRAWING.has(f.format) && entries?.some((e) => e.code === "drawing.output-verified" && (e.doc === undefined || e.doc === f.doc))) return "ok";
  return "unchecked";
}

/** přípona řádku výstupu podle ověření ("" = ověřený) */
export function fileNote(f: OutFile, entries: readonly Entry[] | undefined): string {
  const v = fileVerdict(f, entries);
  if (v === "ok") return "";
  if (v === "fail") return tr(" – KONTROLA SELHALA: {0}", (f.check?.text ?? "").replace(/\s+/g, " ").trim() || "-");
  return tr(" – NEOVĚŘEN (kontrola / zpětné čtení neproběhlo)");
}
