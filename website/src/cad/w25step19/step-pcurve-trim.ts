/**
 * Vlna 25 kolo 19 (stopa step, N19-03): p-křivka delší než hrana se před zápisem STEP ořízne na rozsah hrany.
 *
 * Příčina (syntetický test A z kola 19 – válec Ø14 šikmo zevnitř přes zaoblení R4 rotačního tělesa; totéž s osou
 * posunutou o 0,3 mm): booleovská operace rozdělí elipsu otvoru na rovině na dvě hrany (3,14…5,96 a 6,61…9,42), ale obě
 * nechají SDÍLET jednu p-křivku na válci otvoru – B-splajn přes celou elipsu (uzly 3,14…9,42). Zápis STEP p-křivku zapíše
 * celou (PCURVE → B_SPLINE_CURVE_WITH_KNOTS 3,14…9,42); STEP rozsah hrany nenese, jen vrcholy. Čtečka (OCCT 7.8/7.9)
 * p-křivku, jejíž konce nesedí na vrcholy hrany, zahodí a nahradí průmětem 3D křivky na plochu s hrubou aproximací
 * (odchylka kmitá až 1,6e-5 mm), toleranci hrany ale odhadne z několika bodů (1e-7 mm) → po načtení vadná plocha otvoru
 * (BRepCheck přesně), „tolerance 2,6e-5 při mezi 1e-6“. Model sám je přesně platný. Směr zvenku (test B) projde jen proto,
 * že tam obě hrany dostanou vlastní p-křivku ze zpřesnění (refinePcurves) – sdílená p-křivka nezůstane.
 *
 * Co se dělá (jen text BREP, geometrie se nemění): každá B-splajnová p-křivka hrany, jejíž definiční obor přesahuje rozsah
 * hrany, dostane nový záznam = tentýž B-splajn oříznutý na rozsah hrany (Geom2d_BSplineCurve.Segment – přesné vložení
 * uzlů, tvar křivky se nemění). Výsledek se přijme jen tehdy, když se znovu načte, projde přesnou kontrolou stejně jako
 * vstup a objem se nezmění; jinak null a zapíše se vstupní tvar. Tolerance se nenavyšuje.
 */
import * as r from "replicad";
import { exactCheck, solidsVolume } from "../check";
import { edRecords, splitCurve2ds } from "../formats/step-pcurves";
import { noteBug } from "../w28hlaseni/quiet";

/** p-křivka přesahující rozsah hrany o víc (relativně) se ořízne */
const TRIM_EPS = 1e-9;

export type PcurveTrim = { shape: r.AnyShape; edges: number; pcurves: number };

/** definiční obor B-splajnu (text záznamu Curve2ds typu 7): první a poslední uzel */
export function bsplineDomain(text: string): [number, number] | null {
  const t = text.trim().split(/\s+/).map(Number);
  if (t[0] !== 7) return null;
  const [rat, , , np, nk] = t.slice(1, 6);
  const j = 6 + np * (rat ? 3 : 2);
  const a = t[j];
  const b = t[j + 2 * (nk - 1)];
  return Number.isFinite(a) && Number.isFinite(b) && j + 2 * nk === t.length ? [a, b] : null;
}

/** B-splajnová p-křivka (text záznamu typu 7) oříznutá na [f, l] (Geom2d_BSplineCurve.Segment); null = nejde */
export function segmentCurve2d(text: string, f: number, l: number): string | null {
  const o = r.getOC() as any;
  const t = text.trim().split(/\s+/).map(Number);
  if (t[0] !== 7) return null;
  const [rat, per, deg, np, nk] = t.slice(1, 6);
  const trash: { delete: () => void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete: () => void }), x);
  try {
    const pa = keep(new o.NCollection_Array1_gp_Pnt2d(1, np));
    const wa = keep(new o.NCollection_Array1_double(1, np));
    let j = 6;
    for (let i = 1; i <= np; i++) {
      const p = new o.gp_Pnt2d(t[j], t[j + 1]);
      pa.SetValue(i, p);
      p.delete();
      wa.SetValue(i, rat ? t[j + 2] : 1);
      j += rat ? 3 : 2;
    }
    const ka = keep(new o.NCollection_Array1_double(1, nk));
    const ma = keep(new o.NCollection_Array1_int(1, nk));
    for (let i = 1; i <= nk; i++, j += 2) {
      ka.SetValue(i, t[j]);
      ma.SetValue(i, t[j + 1]);
    }
    if (j !== t.length) return null;
    const bs = keep(rat ? new o.Geom2d_BSplineCurve(pa, wa, ka, ma, deg, !!per) : new o.Geom2d_BSplineCurve(pa, ka, ma, deg, !!per));
    bs.Segment(f, l, 1e-12);
    return (o.GeomToolsWrapper.Write(bs) as string).trim();
  } catch (bug0) {
    noteBug(bug0, "step-pcurve-trim.segmentCurve2d");
    return null;
  } finally {
    for (const x of trash) x.delete();
  }
}

/**
 * Nový tvar s p-křivkami oříznutými na rozsah hran, nebo null (není co oříznout / nejde to bezpečně). Vstupní tvar se
 * nemění; vrácený tvar patří volajícímu (uvolnit `delete()`).
 */
export function trimEdgePcurves(shape: r.AnyShape, dbg?: (m: string) => void): PcurveTrim | null {
  const o = r.getOC() as any;
  const lines = (o.BRepToolsWrapper.Write(shape.wrapped) as string).split("\n");
  const iC2 = lines.findIndex((l) => /^Curve2ds \d+\s*$/.test(l));
  const iC3 = lines.findIndex((l) => /^Curves \d+\s*$/.test(l));
  const iTS = lines.findIndex((l) => /^TShapes \d+\s*$/.test(l));
  if (iC2 < 0 || iC3 < iC2 || iTS < iC3) return null;
  const n2 = Number(lines[iC2].trim().split(/\s+/)[1]);
  const c2 = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
  const eds = c2 && edRecords(lines, iTS + 1);
  if (!c2 || !eds) {
    dbg?.("text BREP nečitelný");
    return null;
  }
  const added: string[] = [];
  let edges = 0;
  for (const ed of eds) {
    const r3 = ed.reps.filter((li) => lines[li].trim().split(/\s+/)[0] === "1");
    if (r3.length !== 1) continue;
    const tk3 = lines[r3[0]].trim().split(/\s+/);
    const f = Number(tk3[3]);
    const l = Number(tk3[4]);
    if (!Number.isFinite(f) || !Number.isFinite(l) || !(l > f)) continue;
    const eps = TRIM_EPS * (1 + Math.abs(f) + Math.abs(l));
    const edits: { li: number; text: string }[] = [];
    const extra: string[] = [];
    let ok = true;
    for (const li of ed.reps) {
      const raw = lines[li].trim();
      const head = raw.split(/\s+/)[0];
      if (head !== "2" && head !== "3") continue;
      // „2 c2 plocha umístění f l“, „3 c2a c2bCN plocha umístění f l“ (spojitost přilepená k indexu)
      const m = head === "2" ? /^2\s+(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+)$/.exec(raw) : /^3\s+(\d+)\s+(\d+)([A-Z]\w*)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+)$/.exec(raw);
      if (!m) {
        ok = false;
        break;
      }
      const pf = Number(head === "2" ? m[4] : m[6]);
      const pl = Number(head === "2" ? m[5] : m[7]);
      if (Math.abs(pf - f) > eps || Math.abs(pl - l) > eps) continue; // p-křivka v jiném rozsahu – nesahat
      const idx = head === "2" ? [Number(m[1])] : [Number(m[1]), Number(m[2])];
      let changed = false;
      const next = idx.map((x) => {
        const txt = x >= 1 && x <= n2 ? c2[x - 1] : null;
        if (!txt || !txt.startsWith("7 ")) return txt;
        const dom = bsplineDomain(txt);
        if (!dom || (dom[0] >= f - eps && dom[1] <= l + eps)) return txt;
        if (dom[0] > f + eps || dom[1] < l - eps) return null; // hrana mimo obor p-křivky – nečekané
        changed = true;
        return segmentCurve2d(txt, f, l);
      });
      if (next.some((x) => x === null)) {
        ok = false;
        break;
      }
      if (!changed) continue;
      const nidx = next.map((x) => (extra.push(x as string), n2 + added.length + extra.length));
      edits.push({ li, text: head === "2" ? `2  ${nidx[0]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : `3  ${nidx[0]} ${nidx[1]}${m[3]} ${m[4]} ${m[5]} ${m[6]} ${m[7]}` });
    }
    if (!ok) {
      dbg?.(`hrana ${f}..${l}: p-křivku oříznout nejde`);
      continue;
    }
    if (!edits.length) continue;
    for (const e of edits) lines[e.li] = e.text;
    added.push(...extra);
    edges++;
    dbg?.(`hrana ${f.toFixed(5)}..${l.toFixed(5)}: oříznuto p-křivek ${extra.length}`);
  }
  if (!edges) return null;
  lines[iC2] = `Curve2ds ${n2 + added.length}`;
  let raw: any = null;
  try {
    raw = o.BRepToolsWrapper.Read([...lines.slice(0, iC3), ...added, ...lines.slice(iC3)].join("\n"));
  } catch {
    raw = null;
  }
  if (!raw || raw.IsNull()) return null;
  const out = r.cast(raw) as r.AnyShape;
  // vstup se kontroluje, jen když výsledek neprošel (u velké skříně jedna kontrola 7 s navíc)
  const after = exactCheck(out).valid;
  const before = after || exactCheck(shape).valid;
  // plochy ani obrysy se oříznutím nemění: stačí rychlé měření jádrem stejně před i po, přesný objem jen při neshodě (VE28-13)
  const same = (a: number, b: number) => Math.abs(b - a) <= 1e-9 * Math.max(1, Math.abs(a));
  let [v0, v1] = [shape, out].map((s) => r.measureVolume(s as r.Shape3D));
  if (!same(v0, v1)) [v0, v1] = [solidsVolume(shape), solidsVolume(out)];
  if ((before && !after) || !same(v0, v1)) {
    dbg?.(`oříznutí zamítnuto: platné ${before}→${after}, objem ${v0}→${v1}`);
    (out as { delete?: () => void }).delete?.();
    return null;
  }
  return { shape: out, edges, pcurves: added.length };
}
