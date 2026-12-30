/**
 * Návrhy údajů k plochám (BD28-03): program ukáže, co z modelu a výkresů vyplývá, a proč – platit začne až po potvrzení.
 * Závit návrh nepotřebuje (nese ho prvek díry). Co nikdo neurčí, je „obecná tolerance“. Čistá funkce, nic neukládá.
 */
import type { FaceLite } from "../agent";
import { parseZone } from "../drawing-fits";
import { holeKindOf } from "../hole-spec";
import { tr } from "../i18n";
import type { CadDoc, Vec3 } from "../types";
import { toleratedDia } from "../w26vykres/proposals";
import type { FactInput, OneTarget } from "./parse";
import { holeFaces, sameCylinder } from "./spec";
import type { Facts } from "./table";

export type Proposal = { /** stálý klíč (odmítnutí platí i po přepočtu) */ key: string; label: string; why: string; target: OneTarget; facts: FactInput; faces: number[] };

/** kolíky ISO 2338 / 8734 a běžné čepy */
const PIN = [2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 40, 50];
const FITTED = /kol[ií]k|pouzd|lo[zž]isk|licovan|lícovan|dowel|bush|bearing|locat|stift|buchse|lager(?!platte)|pass/i;
const PIN_NAME = /[cč]ep|kol[ií]k|h[rř][ií]del|osazen|dowel|spigot|shaft|journal|zapfen|welle/i;
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;
const fmt = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
const key3 = (v: Vec3) => v.map((x) => Math.round(x * 100) / 100).join(",");

export function proposals(doc: CadDoc, faces: readonly FaceLite[], facts: ReadonlyMap<number, Facts>, all = false): Proposal[] {
  const out: Proposal[] = [];
  const holes = holeFaces(doc, faces);
  const toleranced = (i: number) => !!facts.get(i)?.tol.length || !!facts.get(i)?.thread;
  // uložení, která už stojí na výkresech tohoto dílu
  const sheetFits = (doc.drawings ?? []).flatMap((s) => s.annotations.flatMap((a) => {
    const t = toleratedDia(a, a.type === "dim" && "r" in a ? 2 * a.r : undefined);
    return t?.tol.kind === "fit" && parseZone(t.tol.code) ? [{ d: t.d, code: t.tol.code }] : [];
  }));
  const fitOnSheet = (d: number, hole: boolean) => sheetFits.find((x) => near(x.d, d) && parseZone(x.code)!.hole === hole)?.code;
  const done = new Set<number>();
  const push = (key: string, l: number[], target: OneTarget, factsIn: FactInput, label: string, why: string) => {
    l.forEach((i) => done.add(i));
    out.push({ key, label, why, target, facts: factsIn, faces: l });
  };

  const holesSeen = new Set<string>();
  for (const [, h] of holes) {
    if (holesSeen.has(h.id)) continue;
    holesSeen.add(h.id);
    const l = [...holes].filter(([, x]) => x.id === h.id).map(([k]) => k);
    if (h.kind === "tapped" || l.some(toleranced)) continue;
    const sheet = fitOnSheet(h.diameter, true);
    const named = /(?<![A-Za-z])([A-Z]{1,2}\d{1,2})(?![\d,.x×])/.exec(h.name)?.[1];
    const fromName = named && parseZone(named)?.hole && Number(named.replace(/\D/g, "")) !== h.diameter ? named : null;
    const plain = holeKindOf(h) === "simple" && !h.fit;
    const fit = sheet ?? fromName ?? (FITTED.test(h.name) || (plain && PIN.some((p) => near(p, h.diameter))) ? "H7" : null);
    if (!fit) continue;
    const why = sheet ? tr("na výkrese má Ø{0} uložení {1}", fmt(h.diameter), sheet) : fromName ? tr("uložení je v názvu prvku") : FITTED.test(h.name) ? tr("název prvku ukazuje na lícování") : tr("Ø{0} je rozměr kolíku a díra nemá vůli pro šroub", fmt(h.diameter));
    push(`hole:${h.id}`, l, { feature: h.name }, { tol: fit }, tr("{0} – Ø{1} {2}", h.name, fmt(h.diameter), fit), why);
  }

  // díry z odebraného tělesa / importu a čepy: válcová plocha
  const box = faces.reduce<[Vec3, Vec3] | null>((b, f) => (!f.box ? b : !b ? [[...f.box[0]], [...f.box[1]]] : [b[0].map((v, k) => Math.min(v, f.box![0][k])) as Vec3, b[1].map((v, k) => Math.max(v, f.box![1][k])) as Vec3]), null);
  for (const f of faces) {
    const c = f.cyl;
    if (!c || c.cone || done.has(f.index) || holes.has(f.index)) continue;
    const l = sameCylinder(faces, f.index);
    l.forEach((i) => done.add(i));
    if (l.some(toleranced)) continue;
    // celý válec, ne zaoblení rohu
    const area = l.reduce((s, i) => s + (faces.find((x) => x.index === i)?.area ?? 0), 0);
    if (area < 0.75 * 2 * Math.PI * c.r * (c.h[1] - c.h[0])) continue;
    const d = 2 * c.r;
    const sheet = fitOnSheet(d, !!c.inner);
    const std = PIN.some((p) => near(p, d));
    const owner = doc.features.find((x) => !x.suppressed && x.type === "cylinder" && near(x.radius, c.r));
    // čep = válec znatelně menší než díl napříč osou; vnější plášť celého dílu návrh nedostane
    const across = box ? Math.max(...[0, 1, 2].map((k) => (Math.abs(c.d[k]) > 0.5 ? 0 : box[1][k] - box[0][k]))) : 0;
    const pin = !c.inner && std && d < 0.9 * across;
    const fit = sheet ?? (c.inner ? (std ? "H7" : null) : pin || (owner && PIN_NAME.test(owner.name)) ? "h6" : null);
    if (!fit) continue;
    const why = sheet ? tr("na výkrese má Ø{0} uložení {1}", fmt(d), sheet) : c.inner ? tr("Ø{0} je rozměr kolíku a díra nemá vůli pro šroub", fmt(d)) : tr("válcový čep Ø{0} – bývá lícovaný, uložení ověřte", fmt(d));
    push(`cyl:${c.inner ? "i" : "o"}${fmt(d)}:${key3(f.center ?? c.o)}`, l, { face: f.index }, { tol: fit }, tr("{0} F{1} – Ø{2} {3}", c.inner ? tr("díra") : tr("čep"), f.index + 1, fmt(d), fit), why);
  }

  // dosedací plocha: největší rovina dole; má-li už některá plocha tento význam, nehádá se
  if (![...facts.values()].some((f) => f.seat)) {
    const bottom = faces.filter((f) => f.planar && f.normal && f.normal[2] < -0.9999 && f.center && box && near(f.center[2], box[0][2])).sort((a, b) => (b.area ?? 0) - (a.area ?? 0))[0];
    if (bottom && !facts.get(bottom.index)?.ra) push(`seat:bottom`, [bottom.index], { face: bottom.index }, { seat: true, ra: "Ra 1,6" }, tr("F{0} – dosedací plocha, Ra 1,6", bottom.index + 1), tr("největší spodní rovina dílu"));
  }
  const no = new Set(doc.mbd?.dismissed ?? []);
  return all ? out : out.filter((p) => !no.has(p.key));
}
