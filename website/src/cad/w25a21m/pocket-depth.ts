/**
 * Vlna 25 kolo 15 (A21, stopa a21m – ověření kola 14, kap. 2 (8); VER13 c10): HLOUBKA KAPSY A JEJÍ ZMĚNA.
 *
 * „Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm.“ – věta změny se dřív nečetla (otevřený
 * bod „rozměr 2 MNCAD nepřiřadil“) a hloubku kapsy postavené vysunutím obdélníku skici v režimu odebrat MNCAD neporovnal
 * vůbec. Teď:
 *  - změna hloubky jediné kapsy zadání („Kapsu prohloubit o 2 mm“, „deepen the pocket by 2 mm“, „Tasche um 2 mm vertiefen“,
 *    „hloubka kapsy bude 6“, „pocket depth to 6“) přepíše hloubku kapsy v údajích zadání;
 *  - kapsa ze zadání s hloubkou se hledá v modelu jako vysunutí obdélníku a × b (pořadí nerozhoduje) v režimu odebrat ze
 *    skici na základní rovině v úrovni plochy tělesa (dno nebo vrch obálky), slepě do vzdálenosti: stejná hloubka = SHODA,
 *    jiná = NESHODA (BLOKOVÁNO);
 *  - kapsu jinak postavenou (kvádr – w25a21f/brief-part.ts, jiný profil, střední rovina, skrz) hloubku MNCAD neověří: změna
 *    hloubky je pak poctivě K POTVRZENÍ s důvodem, nikdy tiché HOTOVO.
 * Čisté funkce bez jádra; napojení jedním řádkem v w25a21/brief-facts.ts, w25a21/brief-geom.ts a w25gui/brief-op.ts.
 */
import { tr } from "../i18n";
import { briefPockets, type BriefPocket } from "../w25a21f/brief-part";
import type { Feature, Vec3 } from "../types";
import type { GeomFinding } from "../w25a21/brief-geom";
import type { BriefVerdict } from "../w25gui/brief-check";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const num = (s: string) => Number(s.replace(",", "."));
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const POCKET = /(?<![\p{L}])(?:kaps\w*|pocket\w*|recess\w*|tasche\w*)(?![\p{L}])/u;
const DEEPER = /(?<![\p{L}])(?:prohloub\w*|deepen\w*|vertief\w*|hlubsi|deeper|tiefer)(?![\p{L}])/u;
const SHALLOWER = /(?<![\p{L}])(?:zmelc\w*|melci|shallower|flacher\w*)(?![\p{L}])/u;
const N = String.raw`(\d+(?:[.,]\d+)?)`;

export type PocketDepthChange = { sentence: string; rel?: number; to?: number };

/** změny hloubky kapsy v textu zadání (věta = doslovná věta zadání) */
export function pocketDepthChanges(text: string): PocketDepthChange[] {
  const out: PocketDepthChange[] = [];
  for (const raw of text.split(/(?<=[.;!?])\s+|\n+/)) {
    const s = fold(raw);
    if (!POCKET.test(s) || /\d\s*[×x*]\s*\d/.test(s)) continue; // věta s rozměry kapsy = popis, ne změna
    const by = new RegExp(String.raw`(?<![\p{L}])(?:o|by|um)\s+${N}\s*(?:mm)?(?![\p{L}\d])`, "u").exec(s);
    if (by && (DEEPER.test(s) || SHALLOWER.test(s)) && !(DEEPER.test(s) && SHALLOWER.test(s))) {
      out.push({ sentence: raw.trim(), rel: (DEEPER.test(s) ? 1 : -1) * num(by[1]) });
      continue;
    }
    const to = new RegExp(String.raw`(?:hloubk\w*|depth|tiefe)[^\d]{0,24}?(?:bude|na|to|auf|wird|=|is\s+now|becomes?)\s*${N}`, "u").exec(s);
    if (to) out.push({ sentence: raw.trim(), to: num(to[1]) });
  }
  return out;
}

/** změna hloubky jediné kapsy s hloubkou (jinak beze změny – věta zůstane nepřečtená, otázka R23) */
export function applyPocketDepth(pockets: BriefPocket[], text: string): void {
  const withDepth = pockets.filter((p) => p.depth !== undefined);
  if (withDepth.length !== 1) return;
  const p = withDepth[0];
  for (const c of pocketDepthChanges(text)) {
    const d = c.to ?? p.depth! + (c.rel ?? 0);
    if (d > 0) {
      p.depth = Math.round(d * 1e4) / 1e4;
      p.changed = c.sentence;
    }
  }
}

/** obdélníková kapsa modelu: vysunutí obdélníku v režimu odebrat ze skici v rovině plochy tělesa */
function rectCuts(fs: readonly Feature[], bbox: [Vec3, Vec3]): { a: number; b: number; depth: number | null }[] {
  const out: { a: number; b: number; depth: number | null }[] = [];
  for (const f of fs) {
    if (f.suppressed || f.type !== "extrude" || f.mode !== "cut") continue;
    const sk = fs.find((x): x is Extract<Feature, { type: "sketch" }> => x.id === f.sketchId && x.type === "sketch");
    const ents = sk?.entities.filter((e) => !e.construction) ?? [];
    if (!sk || ents.length !== 1 || ents[0].type !== "rect") continue;
    const r = ents[0];
    const k: 0 | 1 | 2 | null = sk.plane.kind === "base" ? ({ XY: 2, XZ: 1, YZ: 0 } as const)[sk.plane.name] : null;
    const onFace = k !== null && sk.plane.kind === "base" && (eq(sk.plane.offset, bbox[0][k]) || eq(sk.plane.offset, bbox[1][k]));
    const blind = !f.symmetric && (!f.extent || (f.extent as { kind?: string }).kind === "blind") && !f.extent2 && !f.thin && !f.draftAngle;
    out.push({ a: Math.min(r.w, r.h), b: Math.max(r.w, r.h), depth: onFace && blind ? f.distance : null });
  }
  return out;
}

/** hloubka kapsy zadání proti modelu (jen kapsy s hloubkou; kvádry odebrání kontroluje w25a21f/brief-part.ts) */
export function pocketDepthFindings(ps: readonly BriefPocket[], fs: readonly Feature[], bbox: [Vec3, Vec3]): GeomFinding[] {
  const out: GeomFinding[] = [];
  const cuts = rectCuts(fs, bbox);
  for (const p of ps) {
    if (p.depth === undefined) continue;
    const want = [p.a, p.b].sort((x, y) => x - y);
    const c = cuts.find((x) => eq(x.a, want[0]) && eq(x.b, want[1]));
    if (c && c.depth !== null) {
      if (!eq(c.depth, p.depth)) out.push({ kind: "mismatch", text: tr("hloubka kapsy {0} × {1}: zadání {2}, model {3}", fmt(p.a), fmt(p.b), fmt(p.depth), fmt(c.depth)) });
      continue;
    }
    if (p.changed) out.push({ kind: "added", text: tr("hloubka kapsy {0} × {1} po změně „{2}“ = {3}: kapsu MNCAD v modelu nenašel jako vysunutí obdélníku od plochy tělesa, hloubku tedy neověří – potvrď ji u uživatele (R23), nebo kapsu postav vysunutím obdélníku", fmt(p.a), fmt(p.b), p.changed, fmt(p.depth)) });
  }
  return out;
}

/** věta změny hloubky kapsy, kterou přečetl applyPocketDepth, už není „nepřečtená“ (nález nese hloubka kapsy) */
export function dropReadPocketSentences(v: BriefVerdict, briefs: readonly string[]): void {
  // jen věty, které applyPocketDepth opravdu použil (jediná kapsa s hloubkou) – jinak věta zůstává otázkou R23
  const pockets: BriefPocket[] = [];
  for (const t of briefs) {
    pockets.push(...briefPockets(fold(t)));
    applyPocketDepth(pockets, t);
  }
  const read = [...new Set(pockets.flatMap((p) => (p.changed ? [p.changed] : [])))];
  if (!read.length) return;
  const head = tr("K POTVRZENÍ (A21): věta zadání nepřečtena – „{0}“: rozměr {1} MNCAD nepřiřadil k žádnému údaji modelu; potvrď význam u uživatele (R23), nebo zadání zapiš tak, aby šlo přečíst").split("{0}")[0];
  const before = v.open.length;
  v.open = v.open.filter((o) => !(o.startsWith(head) && read.some((s) => o.includes(`„${s}“`))));
  v.pending = Math.max(0, v.pending - (before - v.open.length));
}
