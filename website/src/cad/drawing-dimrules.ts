/**
 * Závorky a řetězce kót (vlna 24, R18 – ISO 129-1) z GEOMETRIE kót listu, ne z textu:
 *
 *  R18a – funkční (tolerovaná) kóta nikdy v závorce: kóta v závorce (pomocná, „(…)“) nesmí nést toleranci ani být
 *         funkčním rozměrem listu (`kótovat … funkční …`) → `drawing.dim-aux-functional`.
 *  R18b – žádný uzavřený rozporný řetězec: délkové kóty jedné osy modelu (přes všechny pohledy; šikmé kóty v rámci pohledu
 *         a směru) tvoří graf (uzly = souřadnice konců na ose,
 *         hrany = kóty); kružnice v grafu = uzavřený řetězec. Bez pomocné kóty v závorce → ⚠ `drawing.dim-chain-closed`;
 *         hodnoty na listu (i přepsaný text) se v řetězci nesečtou (součet dílčích ≠ celková) → `drawing.dim-chain-conflict`.
 *  duplicita (vlna 24, kolo 6) – týž rozměr kótovaný dvakrát (cad/drawing-dimdup.ts: stejná osa a interval, stejná kružnice
 *         přes Ø / R / popis díry / délkovou kótu přes kružnici, Ø z boku, R rotační plochy) → ⚠ `drawing.dim-duplicate`.
 *
 * Agent (list agenta – provenance `by`): R18a a rozpor = ✗ a export odmítnut; uzavřený řetězec bez závorky = ⚠ (otevřený
 * bod – stav výstupu „pracovní“, R21). Člověk: vše ⚠ a nabídka v panelu kontroly kót (nic se nezakazuje).
 * Čistý modul (bez jádra): volá ho renderSheet (export všech cest), drawingStatus (`výkres stav`), vyhodnocení listu
 * (sheet-eval.ts) a panel kontroly kót v GUI.
 */
import { dimRounding } from "./w28vykresy2/computed-size";
import { viewName } from "./drawing-centers";
import { annRef } from "./w25e/ann-ids";
import { dimLabel, type PlacedView } from "./drawing";
import { dimAffixes, dimTolOf, fmtDimTol, isAuxDim } from "./dim-tol";
import { isFunctional } from "./drawing-functional";
import { tr } from "./i18n";
import { CodedError } from "./engine/codes";
import { DIM_AUX_KEY, DIM_CHAIN_CONFLICT_KEY, DIM_CHAIN_KEY, DIM_DUP_KEY, type DrawingIssue } from "./drawing-issues";
import { dimDupRank, dimDuplicates } from "./drawing-dimdup";
import { deadFeatureDim, isStaleAuto } from "./w25drw5/stale-feature";
import { dupTolerated, dupVictim } from "./w25mcpd17/smart-dup";
import type { DrawingAnnotation, DrawingDoc } from "./types";

type DimA = Extract<DrawingAnnotation, { type: "dim" }>;
type LinDim = Extract<DrawingAnnotation, { type: "dim"; kind: "horizontal" | "vertical" | "aligned" }>;


export type DimRuleIssue = {
  code: "drawing.dim-aux-functional" | "drawing.dim-chain-closed" | "drawing.dim-chain-conflict" | "drawing.dim-duplicate";
  level: "error" | "warn";
  text: string;
  /** id kót (k označení v GUI a k radě) */
  ids: string[];
  /** navržená oprava jedním klepnutím (GUI „Udělat pomocnou“ / „Odebrat závorku“): kóta a pomocná ano / ne */
  fix?: { id: string; aux: boolean };
  /** nadbytečná kóta nebo popis duplicity – GUI ji smaže jedním klepnutím (v textu `výkres smazat aN`) */
  drop?: string;
};

/** kóta v závorce = pomocná (ISO 129-1): předpona „(“ (Chytré kóty, `výkres upravit … pomocná=ano`) nebo přepsaný text „(…)“ */
export { isAuxDim };

type V3 = [number, number, number];
const upOfCam = (c: { d: V3; x: V3 }): V3 => [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];
/** osa modelu (±), se kterou je vektor kamery rovnoběžný, jinak null (šikmý pomocný pohled) */
function axisOfCam(v: V3): { k: 0 | 1 | 2; s: 1 | -1 } | null {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0) as 0 | 1 | 2;
  return Math.abs(v[k]) > 0.999 ? { k, s: v[k] > 0 ? 1 : -1 } : null;
}

const isLinear = (a: DrawingAnnotation): a is LinDim => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical" || a.kind === "aligned") && !(a as LinDim).ord && a.view !== "sheet";

/** číslo z popisku kóty na listu („(70)“, „25 ±0,1“, „2× 12,5“) – hodnota, kterou čte dílna */
function shownValue(label: string): number | null {
  const m = /(?:^|[^\d,.])(\d+(?:[.,]\d+)?)/.exec(label.replace(/^\s*\d+×\s*/, ""));
  return m ? Number(m[1].replace(",", ".")) : null;
}

const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

/** popisek kóty pro hlášení („a7 (70)“) – id a text jako na listu */
const label = (views: PlacedView[], a: DimA, id: (a: DrawingAnnotation) => string) => `${id(a)} ${dimLabel(a, value(views, a))}`;

function value(views: PlacedView[], a: DimA): number {
  if (a.kind === "diameter") return 2 * a.r;
  if (a.kind === "radius") return a.r;
  if (a.kind === "angle") return 0;
  const p = a as unknown as { a: [number, number]; b: [number, number] };
  if (a.kind === "horizontal") return Math.abs(p.b[0] - p.a[0]);
  if (a.kind === "vertical") return Math.abs(p.b[1] - p.a[1]);
  void views;
  return Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
}

/** AU28-23: pohled kót nálezu – „[pohled horní]“, v různých pohledech „[a5 horní, a15 přední]“ */
function where(l: readonly DrawingAnnotation[], id: (a: DrawingAnnotation) => string): string {
  const seen = l.filter((a) => a.view !== "sheet");
  if (!seen.length) return "";
  return seen.every((a) => a.view === seen[0].view) ? ` [${tr("pohled {0}", viewName(seen[0].view))}]` : ` [${seen.map((a) => `${id(a)} ${viewName(a.view)}`).join(", ")}]`;
}

/**
 * Nálezy R18a / R18b listu. `views` = umístěné pohledy (směr šikmé kóty), `anns` = poznámky listu (se sloučenými Chytrými
 * kótami), `functional` = funkční rozměry listu, `agent` = list agenta (úroveň ✗ / ⚠), `id` = zobrazované id kóty (a1…).
 */
export function dimRuleIssues(views: PlacedView[], anns: readonly DrawingAnnotation[], o: { agent: boolean; functional?: readonly number[]; id?: (a: DrawingAnnotation) => string; canMakeAux?: (a: DrawingAnnotation) => boolean }): DimRuleIssue[] {
  const id = o.id ?? ((a: DrawingAnnotation) => annRef(anns, anns.indexOf(a)));
  const out: DimRuleIssue[] = [];
  const strict = o.agent ? ("error" as const) : ("warn" as const);

  // R18a – kóta v závorce s tolerancí nebo funkčním rozměrem
  for (const a of anns) {
    if (a.type !== "dim" || !isAuxDim(a)) continue;
    const t = dimTolOf(a);
    // tolerance kdekoli v doplňku kóty („ ±0,1 mm)“) – vlna 24, kolo 4
    const tx = t ? fmtDimTol(t.tol) : dimAffixes(a).tol[0];
    const v = value(views, a);
    const fun = a.kind !== "diameter" && a.kind !== "radius" && a.kind !== "angle" && isFunctional(v, o.functional ?? []);
    if (!tx && !fun) continue;
    const why = tx ? tr("nese toleranci {0}", tx) : tr("je funkční rozměr listu {0}", fmt(v));
    const fix = tr("odeberte závorku (výkres upravit {0} pomocná=ne) a do závorky dejte jiný, nefunkční článek řetězu", id(a));
    out.push({ code: "drawing.dim-aux-functional", level: strict, text: tr(DIM_AUX_KEY, `${label(views, a, id)}${where([a], id)} ${why}`, fix), ids: [a.id], fix: { id: a.id, aux: false } });
  }

  // R18b – uzavřené řetězce délkových kót na ose modelu (přes pohledy) nebo v pohledu a směru (šikmé)
  type Edge = { a: LinDim; u: number; v: number; d: number; shown: number | null };
  const groups = new Map<string, LinDim[]>();
  // vlna 24, kolo 4 (OPP1-9): kóty rovnoběžné s osou modelu se seskupí podle OSY MODELU přes všechny pohledy (řetěz 60 + 60
  // v čelním pohledu a celková 120 v půdorysu je týž uzavřený řetězec); souřadnice konců = souřadnice modelu (jako R8 –
  // vodorovně a[0]·s, svisle −a[1]·s). Šikmé kóty a pohledy bez osové kamery zůstávají ve skupině pohledu a směru.
  const model = new Map<LinDim, (p: [number, number]) => number>();
  for (const a of anns) {
    if (!isLinear(a)) continue;
    let dir: string;
    if (a.kind === "aligned") {
      const ang = Math.atan2(a.b[1] - a.a[1], a.b[0] - a.a[0]);
      dir = `al:${Math.round((((ang % Math.PI) + Math.PI) % Math.PI) * 1000)}`;
    } else dir = a.kind;
    const h = a.kind === "horizontal" || (a.kind === "aligned" && Math.abs(a.b[1] - a.a[1]) < 1e-6);
    const vv = a.kind === "vertical" || (a.kind === "aligned" && !h && Math.abs(a.b[0] - a.a[0]) < 1e-6);
    const cam = views.find((v) => v.key === a.view)?.cam;
    const A = cam && (h || vv) ? axisOfCam(h ? cam.x : upOfCam(cam)) : null;
    let k = `${a.view}|${dir}`;
    if (A) {
      k = `model|${A.k}`;
      model.set(a, (p) => (h ? p[0] * A.s : -p[1] * A.s));
    }
    const l = groups.get(k);
    if (l) l.push(a);
    else groups.set(k, [a]);
  }
  const seen = new Set<string>();
  for (const dims of groups.values()) {
    if (dims.length < 2) continue;
    // souřadnice konců kót na ose směru (mm modelu), shluk 0,001 mm
    const axis = (a: LinDim, p: [number, number]): number => {
      const m = model.get(a);
      if (m) return m(p);
      if (a.kind === "horizontal") return p[0];
      if (a.kind === "vertical") return p[1];
      const ux = a.b[0] - a.a[0];
      const uy = a.b[1] - a.a[1];
      const L = Math.hypot(ux, uy) || 1;
      const s = ux < 0 || (Math.abs(ux) < 1e-9 && uy < 0) ? -1 : 1;
      return (s * (p[0] * ux + p[1] * uy)) / L;
    };
    const nodes: number[] = [];
    const node = (x: number) => {
      let i = nodes.findIndex((y) => Math.abs(y - x) < 1e-3);
      if (i < 0) i = nodes.push(x) - 1;
      return i;
    };
    const all: Edge[] = [];
    for (const a of dims) {
      const x0 = axis(a, a.a);
      const x1 = axis(a, a.b);
      if (Math.abs(x1 - x0) < 1e-6) continue;
      const [u, v] = x0 < x1 ? [node(x0), node(x1)] : [node(x1), node(x0)];
      all.push({ a, u, v, d: Math.abs(x1 - x0), shown: shownValue(dimLabel(a, value(views, a))) });
    }
    // řetězce bez pomocných kót zvlášť: kostra vedená přes kótu v závorce by uzavřený řetězec ostatních kót schovala
    const plain = all.filter((e) => !isAuxDim(e.a));
    for (const edges of plain.length < all.length ? [plain, all] : [all]) {
      // kostra (BFS) a základní kružnice: každá hrana mimo kostru uzavírá řetězec
      const adj = new Map<number, { e: Edge; to: number }[]>();
      for (const e of edges) {
        adj.set(e.u, [...(adj.get(e.u) ?? []), { e, to: e.v }]);
        adj.set(e.v, [...(adj.get(e.v) ?? []), { e, to: e.u }]);
      }
      const parent = new Map<number, { from: number; e: Edge } | null>();
      const tree = new Set<Edge>();
      for (const start of adj.keys()) {
        if (parent.has(start)) continue;
        parent.set(start, null);
        const q = [start];
        while (q.length) {
          const n = q.shift()!;
          for (const { e, to } of adj.get(n) ?? []) {
            if (parent.has(to)) continue;
            parent.set(to, { from: n, e });
            tree.add(e);
            q.push(to);
          }
        }
      }
      const pathUp = (n: number): Edge[] => {
        const out: Edge[] = [];
        for (let p = parent.get(n); p; p = parent.get(p.from)) out.push(p.e);
        return out;
      };
      for (const e of edges) {
        if (tree.has(e)) continue;
        // kružnice = cesta u→kořen a v→kořen bez společné části + hrana e
        const pu = pathUp(e.u);
        const pv = pathUp(e.v);
        const common = new Set(pu.filter((x) => pv.includes(x)));
        const cycle = [...pu.filter((x) => !common.has(x)), ...pv.filter((x) => !common.has(x)), e];
        const key = cycle
          .map((c) => c.a.id)
          .sort()
          .join(",");
        if (seen.has(key)) continue;
        seen.add(key);
        const labels = cycle.map((c) => label(views, c.a, id)).join(", ") + where(cycle.map((c) => c.a), id);
        // rozpor: hodnoty na listu se v řetězci nesečtou – celková = nejdelší článek, dílčí = cesta ostatních článků mezi
        // jejími konci (znaménko podle orientace článku na ose)
        if (cycle.every((c) => c.shown !== null)) {
          const total = cycle.reduce((m, c) => (c.d > m.d ? c : m));
          const parts = cycle.filter((c) => c !== total);
          let at = total.u;
          let sum = 0;
          const left = [...parts];
          while (left.length) {
            const i = left.findIndex((c) => c.u === at || c.v === at);
            if (i < 0) break;
            const c = left.splice(i, 1)[0];
            sum += c.u === at ? c.shown! : -c.shown!;
            at = c.u === at ? c.v : c.u;
          }
          if (at === total.v && Math.abs(sum - total.shown!) > 0.006 + cycle.reduce((m, c) => m + dimRounding(c.d), 0)) {
            // kóta, jejíž text neodpovídá geometrii (přepsaný text), jinak celková
            const wrong = cycle.find((c) => Math.abs(c.shown! - c.d) > 0.006) ?? total;
            const fix = tr("opravte přepsaný text kóty (měřená hodnota: výkres upravit {0} text=\"\") nebo kótu smažte – hodnota kóty plyne z geometrie", id(wrong.a));
            out.push({ code: "drawing.dim-chain-conflict", level: strict, text: tr(DIM_CHAIN_CONFLICT_KEY, labels, fmt(sum), `${id(total.a)} ${fmt(total.shown!)}`, fix), ids: cycle.map((c) => c.a.id) });
            continue;
          }
        }
        // týž rozměr dvakrát (dvě kóty mezi stejnými body) = duplicita (výkres stav „Duplicity“), ne uzavřený řetězec
        if (cycle.length === 2 || cycle.some((c) => isAuxDim(c.a)) || (edges === all && plain.length < all.length)) continue;
        // Od nejdelšího článku zkoušíme jen kóty, jejichž změna zachová určující rozměry listu.
        const free = cycle.filter((c) => !dimTolOf(c.a) && !dimAffixes(c.a).tol.length && !isFunctional(c.d, o.functional ?? []));
        const pick = free.sort((a, b) => b.d - a.d).find((c) => !o.canMakeAux || o.canMakeAux(c.a));
        const advice = pick
          ? tr("jednu nefunkční kótu dejte do závorky: výkres upravit {0} pomocná=ano (nebo ji smažte: výkres smazat {0})", id(pick.a))
          : tr("upravte řetězec ručně se zachováním určujících kót a tolerancí");
        out.push({ code: "drawing.dim-chain-closed", level: "warn", text: tr(DIM_CHAIN_KEY, labels, advice), ids: cycle.map((c) => c.a.id), ...(pick ? { fix: { id: pick.a.id, aux: true } } : {}) });
      }
    }
  }

  // vlna 24, kolo 6 (vd1 – R4O1-13, REG4-2-3, VER4-v-TXT-11): týž rozměr dvakrát (ISO 129-1) z geometrie kót a pohledů
  // (cad/drawing-dimdup.ts): 52 i Ø52 téže hlavové kružnice, 165 × 165 i Ø165 příruby, popis „Ø16 skrz“ i ruční R8, R3
  // drážky vlevo i vpravo od osy … Pomocná kóta v závorce je výslovně informativní – skupina s jedinou nepomocnou kótou
  // není duplicita. ⚠ (list agenta i člověka) = otevřený bod výstupu (R21 – stav pracovní); oprava: nadbytečnou kótu smazat
  // nebo dát do závorky (navržena délková kóta bez tolerance a funkce – Ø / R / popis díry na kulatém prvku zůstává).
  for (const g of dimDuplicates(views, anns)) {
    // zastaralá kóta smazaného prvku se hlásí sama (dim-detached „smažte ji“) – rada smazat místo ní novou by si odporovala
    const real = g.filter((a) => !isAuxDim(a) && !isStaleAuto(a) && !(a.type === "dim" && deadFeatureDim(views.find((v) => v.key === a.view), a)));
    if (real.length < 2) continue;
    const show = (a: DrawingAnnotation) => (a.type === "dim" ? label(views, a, id) : a.type === "callout" ? `${id(a)} ${a.lines.join(" ")}` : id(a));
    const rank = (a: DrawingAnnotation) => dimDupRank(a, (x) => x.type === "dim" && (!!dimTolOf(x) || (x.kind !== "diameter" && x.kind !== "radius" && x.kind !== "angle" && isFunctional(value(views, x), o.functional ?? []))));
    // nadbytečná = nejsnáze postradatelná (prostá délková > Ø / R > tolerovaná / funkční > popis), při shodě pozdější
    // kolo 17 (mcpd, AG17-04): tolerovaná kóta (H7, ±, úchylky) se ke smazání nenavrhuje – w25mcpd17/smart-dup.ts
    const victim = dupVictim(real, rank);
    const fix = !victim ? tr("všechny kóty skupiny nesou toleranci – ponechte jednu a toleranci ostatních do ní přeneste (výkres tolerance aN …), pak nadbytečnou smažte") : victim.type === "dim" ? tr("nadbytečnou kótu smažte (výkres smazat {0}) nebo ji dejte do závorky (výkres upravit {0} pomocná=ano)", id(victim)) : real.some((a) => a !== victim && dupTolerated(a)) ? tr("nadbytečný popis smažte (výkres smazat {0}) – tolerance zůstává na druhé kótě", id(victim)) : tr("nadbytečný popis smažte (výkres smazat {0}) nebo smažte druhou kótu", id(victim));
    out.push({ code: "drawing.dim-duplicate", level: "warn", text: tr(DIM_DUP_KEY, real.map(show).join(" = ") + where(real, id), fix), ids: real.map((a) => a.id), ...(victim ? { drop: victim.id } : {}), ...(victim?.type === "dim" ? { fix: { id: victim.id, aux: true } } : {}) });
  }
  return out;
}

/** ✗ nález R18 na listu agenta → export odmítnut (stejně jako R8 `dimsGate`; všechny cesty agenta přes renderSheet) */
export function dimRulesGate(sheetName: string, issues: readonly DimRuleIssue[]): void {
  const bad = issues.find((x) => x.level === "error");
  if (bad) throw new CodedError(bad.code, [sheetName, tr("export odmítnut – {0}", bad.text)], undefined, "error");
}

/** nálezy R18 jako hlášení listu (`výkres stav`, vyhodnocení listu na konci bloku / běhu – kód, úroveň podle provenance) */
export function dimRuleSheetIssues(views: PlacedView[], anns: readonly DrawingAnnotation[], o: { dimFunctional?: readonly number[] }, s: Pick<DrawingDoc, "by" | "id"> | undefined, canMakeAux?: (a: DrawingAnnotation) => boolean): DrawingIssue[] {
  const agent = !s || s.by === "agent" || s.by === "loaded"; // „loaded“ = list agenta (OPP1-15, jako drawing-dimcheck agentSheet)
  return dimRuleIssues(views, anns, { agent, functional: o.dimFunctional, canMakeAux }).map((i) => ({ level: i.level, code: i.code, kind: "other" as const, text: i.text, ...(s?.id ? { sheetId: s.id } : {}), data: { ids: i.ids } }));
}
