/**
 * Vlna 26 N22-03 + A7: kolize velké sestavy s průběžnými výsledky. Dřív kontrola buď doběhla celá, nebo nevrátila nic
 * („běh skončí po ~410 s bez verdiktu“). Teď:
 *
 *  - jádro dostane čas (`ms`) a vrátí i to, co nestihlo (`stats.open` – dvojice s důvodem); hotové dvojice zůstávají v paměti
 *    dvojic (a v CLI v souboru výstupní složky), takže další volání počítá JEN neurčené dvojice;
 *  - levné dvojice (obálky, paměť, sítě) se rozhodnou všechny před první přesnou, aby pokrytí rostlo co nejrychleji;
 *  - pokrytí v % = dvojice s doloženým výsledkem / všechny dvojice; dvojice bez výsledku se vypíšou a jdou do CSV;
 *  - `✓ bez kolizí` smí stát jen u pokrytí 100 %.
 */
import type { ClashDetail } from "../clash-class";
import { className, leafLabel, nf, pathA, pathB, undeterminedWhy } from "../clash-report";
import { tr } from "../i18n";
import type { OpenPair, StatsLike } from "./clash-opts";
import type { OpenSeg } from "./motion-open";
import type { CadDoc } from "../types";

export * from "./clash-opts";
/** délka jednoho úseku kontroly v CLI a v panelu – po něm se výsledek uloží a ukáže */
export const SLICE_MS = 30_000;

export const openOf = (st: StatsLike | undefined): number => st?.openCount ?? st?.open?.length ?? 0;
/** podíl dvojic s doloženým výsledkem 0–1 (nevyhodnotitelná = bez výsledku) */
export function coverage(st: StatsLike | undefined): number {
  if (!st || !st.pairs) return 1;
  return Math.max(0, (st.pairs - openOf(st) - st.undetermined) / st.pairs);
}
/** „98,7 %“ – 100 % jen při úplném pokrytí (99,99 se nezaokrouhlí nahoru) */
export function coverageText(st: StatsLike | undefined): string {
  const c = coverage(st);
  const p = c >= 1 ? 100 : Math.min(99.9, Math.floor(c * 1000) / 10);
  return `${nf(p, 1)} %`;
}

/** kolik dvojic ve výčtu v hlášce a ve výpisu (celý seznam je v tabulce CSV) */
const IN_TEXT = 5;
const IN_LIST = 50;
const pairText = (doc: CadDoc, o: OpenPair): string => `${leafLabel(doc, o.aPath)} × ${leafLabel(doc, o.bPath)}`;
const unfinished = (st: StatsLike): OpenPair[] => (st.open ?? []).filter((o) => o.why === "time");

/** AU28-16: neúplná kontrola – kolik dvojic má výsledek, kolik ne, které to jsou a čím pokračovat */
export function incompleteText(doc: CadDoc, st: StatsLike): string {
  const n = st.openCount ?? 0;
  const names = unfinished(st).slice(0, IN_TEXT).map((o) => pairText(doc, o));
  const list = names.join("; ") + (n > names.length ? tr(" … a dalších {0}", n - names.length) : "");
  return tr("kontrola kolizí NENÍ hotová: z {0} dvojic má výsledek {1} ({2}), {3} nemá, protože došel čas. Chybí: {4}. Pokračuj příkazem kolize pokračovat (spočítá jen chybějící), celý seznam dá kolize seznam bez výsledku nebo kolize export.", st.pairs, st.pairs - n - st.undetermined, coverageText(st), n, list);
}
/** řádky výpisu dvojic bez výsledku (`kolize seznam [bez výsledku]`) */
export function openLines(doc: CadDoc, st: StatsLike | undefined): string[] {
  const open = st?.open ?? [];
  if (!st || !open.length) return [];
  const total = Math.max(open.length, openOf(st));
  return [
    tr("Dvojice bez výsledku: {0} z {1} – dopočítá je kolize pokračovat", total, st.pairs),
    ...open.slice(0, IN_LIST).map((o) => ` · ${pairText(doc, o)} – ${openWhy(o.why)}`),
    ...(total > Math.min(open.length, IN_LIST) ? [tr("  … a dalších {0} (celý seznam v tabulce CSV)", total - Math.min(open.length, IN_LIST))] : []),
  ];
}
/** strojová data dvojic bez výsledku (JSON `entries[].data.items`) */
export const openItems = (doc: CadDoc, st: StatsLike): object[] => unfinished(st).slice(0, 200).map((o) => ({ a: leafLabel(doc, o.aPath), b: leafLabel(doc, o.bPath), aPath: o.aPath, bPath: o.bPath }));

const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const num = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? "" : String(Math.round(v * 1e4) / 1e4).replace(".", ","));

/** jeden řádek tabulky kontroly; pohyb plní i čas od–do a nejmenší mezeru */
export type ClashRow = { a: string; b: string; verdict: string; volume?: number; depth?: number; from?: number; to?: number; gap?: number; why?: string };
/** tabulka CSV (středník, desetinná čárka, BOM pro Excel) */
export function clashCsv(rows: readonly ClashRow[]): string {
  const head = [tr("díl A"), tr("díl B"), tr("výsledek"), tr("objem průniku [mm³]"), tr("hloubka [mm]"), tr("čas od [s]"), tr("čas do [s]"), tr("nejmenší mezera [mm]"), tr("důvod")];
  return "\ufeff" + [head, ...rows.map((r) => [r.a, r.b, r.verdict, num(r.volume), num(r.depth), num(r.from), num(r.to), num(r.gap), r.why ?? ""])].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

export const openWhy = (w: OpenPair["why"]): string => (w === "time" ? tr("nestihlo se v časovém limitu – kolize pokračovat") : tr("přesný průnik v jádře selhal – kontrola přesně obou dílů"));

/** řádky statické kontroly: nalezené dvojice po třídách, pak dvojice bez výsledku */
export function staticRows(doc: CadDoc, list: readonly ClashDetail[], st: StatsLike | undefined): ClashRow[] {
  return [
    ...list.map((x) => ({ a: leafLabel(doc, pathA(x)), b: leafLabel(doc, pathB(x)), verdict: className(x.cls), volume: x.volume, depth: x.depth, why: x.cls === "undetermined" ? undeterminedWhy(x) : undefined })),
    ...(st?.open ?? []).map((o) => ({ a: leafLabel(doc, o.aPath), b: leafLabel(doc, o.bPath), verdict: tr("NEVYHODNOCENO"), why: openWhy(o.why) })),
  ];
}

export const segWhy = (w: OpenSeg["why"]): string =>
  w === "time"
    ? tr("časový limit – pohyb pokračovat")
    : w === "budget"
      ? tr("vyčerpán počet mezipoloh – pohyb pokračovat")
      : w === "depth"
        ? tr("mez hloubky zjemnění – pohyb pokračovat")
        : w === "pose"
          ? tr("mezipoloha neřešitelná")
          : w === "bound"
            ? tr("díly téměř v dotyku – průnik mezi polohami nejde vyloučit výpočtem meze posunu")
            : tr("klouzání v dotyku s natáčením – technologický kontakt, průnik mezi polohami nejde vyloučit");

type MotionLike = { steps: readonly { i: number; t: number; clashes?: readonly object[] }[] } & { between?: readonly { a: string; b: string; t: number; k0: number; k1: number }[]; sweep?: { open?: OpenSeg[] } };
/** řádky pohybové studie: kolize dvojice s časem od–do, kontakty mezi polohami, neurčené úseky s mezerou a důvodem */
export function motionRows(doc: CadDoc, res: MotionLike | null | undefined): ClashRow[] {
  if (!res) return [];
  const name = (id: string) => leafLabel(doc, [id]);
  const out: ClashRow[] = [];
  const live = new Map<string, ClashRow & { k: number }>();
  for (const s of res.steps)
    for (const c0 of s.clashes ?? []) {
      const c = c0 as ClashDetail;
      const key = `${pathA(c).join("/")}|${pathB(c).join("/")}|${c.cls ?? ""}`;
      const cur = live.get(key);
      if (cur && cur.k >= s.i - 1) {
        cur.k = s.i;
        cur.to = s.t;
        cur.volume = Math.max(cur.volume ?? 0, c.volume);
        cur.depth = Math.max(cur.depth ?? 0, c.depth ?? 0) || undefined;
        continue;
      }
      const row = { a: leafLabel(doc, pathA(c)), b: leafLabel(doc, pathB(c)), verdict: c.cls ? className(c.cls) : tr("skutečné"), volume: c.volume, depth: c.depth, from: s.t, to: s.t, gap: 0, k: s.i };
      live.set(key, row);
      out.push(row);
    }
  for (const b of res.between ?? []) out.push({ a: name(b.a), b: name(b.b), verdict: tr("průnik mezi polohami"), from: b.t, to: b.t, gap: 0, why: tr("mezi kroky {0} a {1}", b.k0, b.k1) });
  for (const o of res.sweep?.open ?? []) out.push({ a: name(o.a), b: name(o.b), verdict: o.why === "contact" ? tr("technologický kontakt") : tr("NEVYHODNOCENO"), from: o.t0, to: o.t1, gap: o.gap, why: segWhy(o.why) });
  return out;
}
