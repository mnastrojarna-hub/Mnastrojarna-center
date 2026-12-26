/**
 * Značky svarů na výkrese (ISO 2553) generované z 3D svarů: každý svar dílu (housenka, tupý svar s úpravou, děrový,
 * bodový – výsledek stavby ve stavu prvku `status.data.weld`) i ruční Značka svaru s hranou dostane odkazovou čáru se šipkou
 * ke spoji v pohledu, kde je spoj nejlépe vidět (průřez svaru = pohled podél spoje), referenční čáru a značku s velikostí,
 * délkou × počtem (roztečí), oboustranností, svarem kolem, montážním svarem a metodou. Ruční značky bez hrany se vypíšou
 * pod sebe vlevo dole. Kreslí se do čar a textů listu – tedy do SVG, DXF, DWG i PDF.
 */
import { tr } from "./i18n";
import type { DText, Poly } from "./drawing";
import type { CadDoc, FeatureStatus, Vec2, Vec3 } from "./types";
import { weldInfoOf } from "./ext/weld-table";
import { symbolData, symbolText, weldSymbolGeometry, type SymbolData, type SymbolKind } from "./ext/weld-symbol";
import type { WeldAnchor, WeldInfo } from "./ext/weld-calc";
import { tagUnit } from "./drawing-units";
import { segmentsCross } from "./drawing-balloons";

export type WeldMark = { id: string; label: string; sym: SymbolData; anchor: WeldAnchor | null };

const PREP_KIND: Record<string, SymbolKind> = { I: "I", V: "V", Y: "Y", X: "X", U: "U", UU: "UU", HV: "halfV", HY: "HY", K: "K", J: "J", JJ: "JJ" };

/** Značka svaru ISO 2553 z výsledku 3D svaru. */
export function symbolOfWeld(w: WeldInfo): SymbolData {
  const base: SymbolData = { kind: "fillet", size: 0, length: 0, pitch: 0, allAround: !!w.allAround, field: !!w.field, otherSide: false, note: "", ...(w.process ? { process: w.process } : {}) };
  switch (w.kind) {
    case "fillet":
      return { ...base, kind: "fillet", size: Math.round((w.sizeLabel === "z" ? (w.z ?? w.size) : (w.a ?? w.size)) * 10) / 10, prefix: w.sizeLabel === "z" ? "z" : "a", ...(w.segLen && w.pitch ? { length: w.segLen, pitch: w.pitch, count: Math.max(1, Math.round(w.count / (w.both ? 2 : 1))) } : {}), ...(w.both ? { both: true } : {}) };
    case "groove":
      return { ...base, kind: PREP_KIND[w.prep ?? "V"] ?? "V", size: Math.round((w.t ?? w.size) * 10) / 10, prefix: "s", ...(w.angle ? { angle: w.angle } : {}), ...(w.g ? { gap: Math.round(w.g * 10) / 10 } : {}), ...(w.c ? { rootFace: w.c } : {}), ...(w.backing ? { backing: true } : {}) };
    case "plug":
      return { ...base, kind: "plug", size: w.size, prefix: "Ø", ...(w.count > 1 ? { count: w.count, pitch: w.pitch ?? 0 } : {}) };
    case "slot":
      return { ...base, kind: "plug", size: w.size, prefix: "c", length: w.slotLen ?? 0, ...(w.count > 1 ? { count: w.count, pitch: w.pitch ?? 0 } : {}) };
    case "spot":
      return { ...base, kind: "spot", size: w.size, prefix: "Ø", ...(w.count > 1 ? { count: w.count, pitch: w.pitch ?? 0 } : {}) };
  }
}

/** Má díl svary (prvky karty Svařence s výsledkem pro výkres)? */
export const hasWelds = (doc: CadDoc) => doc.kind !== "assembly" && doc.features.some((f) => f.type === "ext" && !f.suppressed && (f.ext === "weld.bead" || f.ext === "weld.groove" || f.ext === "weld.plug" || f.ext === "weld.spot" || f.ext === "weld.symbol"));

/** Názvy těles svarového kovu (výsledek stavby `status.data.weld.body`) – kontrola kót jejich plochy vynechá (značka svaru je určí). */
export function weldBodyNames(doc: CadDoc, status: FeatureStatus[] | null | undefined): Set<string> {
  const st = new Map((status ?? []).map((s) => [s.id, s]));
  const out = new Set<string>();
  for (const f of doc.features) {
    if (f.type !== "ext" || f.suppressed || !f.ext.startsWith("weld.")) continue;
    const b = weldInfoOf(st.get(f.id))?.body;
    if (b) out.add(b);
  }
  return out;
}

/** Značky svarů dílu z dokumentu a stavu prvků po stavbě (v pořadí historie). */
export function weldMarksOf(doc: CadDoc, status: FeatureStatus[] | null | undefined): WeldMark[] {
  const st = new Map((status ?? []).map((s) => [s.id, s]));
  const out: WeldMark[] = [];
  for (const f of doc.features) {
    if (f.type !== "ext" || f.suppressed || !f.ext.startsWith("weld.")) continue;
    const s = st.get(f.id);
    if (s?.ok === false) continue;
    if (f.ext === "weld.symbol") {
      const a = (s?.data as { weldMark?: { anchors?: WeldAnchor[] } } | undefined)?.weldMark?.anchors?.[0] ?? null;
      out.push({ id: f.id, label: f.name, sym: symbolData(f.data ?? {}), anchor: a });
      continue;
    }
    const w = weldInfoOf(s);
    if (!w) continue;
    out.push({ id: f.id, label: f.name, sym: symbolOfWeld(w), anchor: w.anchors?.[0] ?? null });
  }
  return out;
}

/** Pohled listu pro značky: kamera (směr pohledu), obdélník na listu a promítnutí bodu modelu na list. */
export type WeldView = { key: string; d: Vec3; rect: [number, number, number, number]; at: (p: Vec3) => Vec2 };
type Rect = { x: number; y: number; w: number; h: number };
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** úsečka A–B protíná obdélník (Liang–Barsky) */
function segHitsRect(A: Vec2, B: Vec2, r: Rect): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = B[0] - A[0];
  const dy = B[1] - A[1];
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-dx, A[0] - r.x) && clip(dx, r.x + r.w - A[0]) && clip(-dy, A[1] - r.y) && clip(dy, r.y + r.h - A[1]) && t0 <= t1;
}

/**
 * Nakreslí značky do listu. `views` = pravoúhlé pohledy (bez izometrie), `busy` = obsazená místa (pohledy, razítko, tabulky),
 * `bounds` = vnitřek rámu. Vrací počet umístěných značek a texty legendy (ruční značky bez hrany).
 * `cross` = čáry, které odkazová čára značky nesmí křížit (U12, w24r4-ux2: odkazové čáry pozic na výkresu sestavy).
 */
export function weldSymbolsOnSheet(marks: WeldMark[], views: WeldView[], polys: Poly[], texts: DText[], bounds: { left: number; right: number; top: number; bottom: number }, busy: Rect[] = [], cross: [Vec2, Vec2][] = []): { placed: number; legend: number } {
  const used: Rect[] = [];
  /** odkazové čáry už umístěných značek */
  const leads: [Vec2, Vec2][] = [];
  let placed = 0;
  const legend: WeldMark[] = [];
  const L = 30;
  /** nejlevnější volné místo do 90 mm od svaru v pohledu `v` (délka odkazu + křížení odkazů značek, kót a textů) */
  const nearest = (v: WeldView, a: WeldAnchor, sym: SymbolData, rectOf: (k: Vec2, f: boolean) => Rect, crossed: (A: Vec2, B: Vec2) => number) => {
    const tip = v.at(a.p);
    const near = busy.filter((b) => b.x < tip[0] + 135 && b.x + b.w > tip[0] - 135 && b.y < tip[1] + 105 && b.y + b.h > tip[1] - 105);
    const own = (u: Rect) => Math.abs(u.x - v.rect[0]) < 1e-6 && Math.abs(u.y - v.rect[1]) < 1e-6;
    const others = views.filter((o) => o !== v).map((o) => ({ x: o.rect[0], y: o.rect[1], w: o.rect[2], h: o.rect[3] }));
    let best: { knee: Vec2; flip: boolean; tipAt: Vec2; sym: SymbolData; ok: boolean; cost: number } | null = null;
    for (let j = -18; j <= 18; j++)
      for (let i = -18; i <= 18; i++) {
        const k: Vec2 = [tip[0] + i * 5, tip[1] + j * 5];
        const len = Math.hypot(i * 5, j * 5);
        // vodorovný a svislý odkaz splývá s hranami
        if (len < 12 || len > 90 || !i || !j || (best && len >= best.cost)) continue;
        for (const f of [k[0] < tip[0], k[0] >= tip[0]]) {
          const rr = rectOf(k, f);
          if (rr.x < bounds.left || rr.x + rr.w > bounds.right || rr.y < bounds.top || rr.y + rr.h > bounds.bottom) continue;
          if (used.some((u) => hit(u, rr)) || near.some((u) => hit(u, rr)) || leads.some(([c, d]) => segHitsRect(c, d, rr)) || others.some((o) => segHitsRect(tip, k, o)) || used.some((u) => segHitsRect(tip, k, u)) || cross.some(([c, d]) => segmentsCross(tip, k, c, d) || segHitsRect(c, d, rr))) continue;
          const cost = len + 80 * crossed(tip, k) + 6 * near.filter((u) => !own(u) && segHitsRect(tip, k, u)).length;
          if (!best || cost < best.cost) best = { knee: k, flip: f, tipAt: tip, sym, ok: true, cost };
        }
      }
    return best;
  };
  for (const m of marks) {
    if (!m.anchor || !views.length) {
      legend.push(m);
      continue;
    }
    const a = m.anchor;
    const rectOf = (k: Vec2, f: boolean): Rect => ({ x: f ? k[0] - L - 12 : k[0] - 3, y: k[1] - 10, w: L + 15, h: 17 });
    /** umístění značky u pohledu `v`; `wide` = volné místo kdekoli v rámu (vd1 – REG4-3-5) */
    const place = (v: WeldView, wide: boolean): { knee: Vec2; flip: boolean; tipAt: Vec2; sym: SymbolData; ok: boolean } => {
      const tip = v.at(a.p);
      const [rx, ry, rw, rh] = v.rect;
      const cx = rx + rw / 2;
      const cy = ry + rh / 2;
      // směr odkazu: ven ze svaru (průmět), jinak od středu pohledu
      const q = v.at([a.p[0] + a.out[0] * 10, a.p[1] + a.out[1] * 10, a.p[2] + a.out[2] * 10]);
      let dx = q[0] - tip[0];
      let dy = q[1] - tip[1];
      if (Math.hypot(dx, dy) < 1e-6) {
        dx = tip[0] - cx;
        dy = tip[1] - cy;
      }
      if (Math.hypot(dx, dy) < 1e-6) dy = -1;
      const l = Math.hypot(dx, dy);
      dx /= l;
      dy /= l;
      // ze šipky šikmo ven z obdélníku pohledu (+ 10 mm)
      const exit = (t: number) => {
        const x = tip[0] + dx * t;
        const y = tip[1] + dy * t;
        return x < rx || x > rx + rw || y < ry || y > ry + rh;
      };
      let t = 0;
      while (t < 400 && !exit(t)) t += 1;
      const knee0: Vec2 = [tip[0] + dx * (t + 10), tip[1] + dy * (t + 10)];
      // v rámu a bez překryvu s jinou značkou / pohledem (posun po 9 mm svisle)
      // odkazová čára nesmí křížit jiný pohled
      const others = views.filter((o) => o !== v).map((o) => ({ x: o.rect[0], y: o.rect[1], w: o.rect[2], h: o.rect[3] }));
      const fit = (k: Vec2, f: boolean, from: Vec2 = tip) => {
        const rr = rectOf(k, f);
        return rr.x >= bounds.left && rr.x + rr.w <= bounds.right && rr.y >= bounds.top && rr.y + rr.h <= bounds.bottom && !used.some((u) => hit(u, rr)) && !busy.some((u) => hit(u, rr)) && !others.some((o) => segHitsRect(from, k, o)) && !cross.some(([c, d]) => segmentsCross(from, k, c, d) || segHitsRect(c, d, rr));
      };
      if (wide) {
        // vlna 24, kolo 6 (vd1 – REG4-3-5): kolem pohledu není místo (sestava v malém měřítku, mezi pohledy pozice a jejich
        // odkazy) – volné místo kdekoli v rámu, nejkratší odkaz; nejdřív odkaz, který nekříží texty ani kóty listu, pak bez toho
        const own = (u: Rect) => Math.abs(u.x - rx) < 1e-6 && Math.abs(u.y - ry) < 1e-6;
        const grid: Vec2[] = [];
        for (let y = bounds.top + 10; y <= bounds.bottom - 7; y += 3) for (let x = bounds.left + 3; x <= bounds.right - 3; x += 3) grid.push([x, y]);
        grid.sort((p, s) => Math.hypot(p[0] - tip[0], p[1] - tip[1]) - Math.hypot(s[0] - tip[0], s[1] - tip[1]));
        for (const strict of [true, false])
          for (const kk of grid) {
            if (strict && busy.some((u) => !own(u) && segHitsRect(tip, kk, u))) continue;
            const f = [kk[0] < cx, kk[0] >= cx].find((x) => fit(kk, x));
            if (f !== undefined) return { knee: kk, flip: f, tipAt: tip, sym: m.sym, ok: true };
          }
        return { knee: knee0, flip: knee0[0] < cx, tipAt: tip, sym: m.sym, ok: false };
      }
      // nejdřív dál ve směru odkazu (ven ze svaru); u tupého svaru i z druhé strany spoje (šipka na kořen = značka „druhá strana“);
      // pak svisle kolem
      const back = a.depth && a.depth > 0 ? v.at([a.p[0] - a.out[0] * a.depth, a.p[1] - a.out[1] * a.depth, a.p[2] - a.out[2] * a.depth]) : null;
      let tb = 0;
      if (back) while (tb < 400 && !(back[0] - dx * tb < rx || back[0] - dx * tb > rx + rw || back[1] - dy * tb < ry || back[1] - dy * tb > ry + rh)) tb += 1;
      const tries: { k: Vec2; other: boolean }[] = [];
      for (let j = 0; j < 14; j++) tries.push({ k: [tip[0] + dx * (t + 10 + j * 7), tip[1] + dy * (t + 10 + j * 7)], other: false });
      if (back) for (let j = 0; j < 14; j++) tries.push({ k: [back[0] - dx * (tb + 10 + j * 7), back[1] - dy * (tb + 10 + j * 7)], other: true });
      for (let k = 1; k < 24; k++) tries.push({ k: [knee0[0], knee0[1] + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 9], other: false });
      // U12 (w24r4-ux2): až nakonec vodorovně ven z pohledu (bližší strana první) ve výšce šipky a kolem – když nad / pod pohledem
      // není místo nebo by odkaz křížil odkazové čáry pozic; dřívější pokusy mají přednost, rozvržení, která už vyšla, se nemění
      for (const side of tip[0] - rx > rx + rw - tip[0] ? [1, -1] : [-1, 1])
        for (let j = 0; j < 8; j++)
          for (let k = 0; k < 9; k++) tries.push({ k: [side > 0 ? rx + rw + 10 + j * 7 : rx - 10 - j * 7, tip[1] + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 9], other: false });
      for (const tr0 of tries) {
        const kk = tr0.k;
        for (const f of [kk[0] < cx, kk[0] >= cx]) {
          if (!fit(kk, f, tr0.other && back ? back : tip)) continue;
          if (tr0.other && back) return { knee: kk, flip: f, tipAt: back, sym: { ...m.sym, otherSide: !m.sym.otherSide }, ok: true };
          return { knee: kk, flip: f, tipAt: tip, sym: m.sym, ok: true };
        }
      }
      return { knee: knee0, flip: knee0[0] < cx, tipAt: tip, sym: m.sym, ok: false };
    };
    // pohled, ve kterém je vidět průřez svaru (pohled podél spoje); jinak první. Vlna 24, kolo 6 (vd1 – REG4-3-5): když u něj
    // není místo, další pohledy, kde je spoj vidět (šipka na hranu svaru), a teprve pak volné místo kdekoli v rámu; dřív značka
    // „nouzově“ u kraje pohledu – text „a5“ přes obrys a referenční čára přes odkazy pozic (3 překryvy → výstup PRACOVNÍ)
    const order = [...views].sort((p, q) => Math.abs(dot(q.d, a.dir)) - Math.abs(dot(p.d, a.dir)));
    const first = place(order[0], false);
    let r = first;
    for (const v of order.slice(1)) if (!r.ok) r = place(v, false);
    for (const v of order) if (!r.ok) r = place(v, true);
    // vlna 27 (UK27-02): svařenec s mnoha svary – odkaz přes půl listu nebo přes odkaz jiné značky → kratší místo poblíž svaru
    const crossed = (A: Vec2, B: Vec2) => leads.filter(([c, d]) => segmentsCross(A, B, c, d)).length;
    const cost = (q: { knee: Vec2; tipAt: Vec2 }) => Math.hypot(q.knee[0] - q.tipAt[0], q.knee[1] - q.tipAt[1]) + 80 * crossed(q.tipAt, q.knee);
    if (r.ok && cost(r) > 60) {
      const near = order.map((v) => nearest(v, a, m.sym, rectOf, crossed)).filter((x) => x !== null);
      for (const c of near) if (c.cost < cost(r) - 15) r = c;
    }
    if (!r.ok) r = { ...first, knee: [Math.max(bounds.left + L + 14, Math.min(bounds.right - L - 14, first.knee[0])), Math.max(bounds.top + 10, Math.min(bounds.bottom - 8, first.knee[1]))] };
    used.push(rectOf(r.knee, r.flip));
    leads.push([r.tipAt, r.knee]);
    const g = weldSymbolGeometry(r.sym, r.knee, r.tipAt, { flip: r.flip, len: L });
    const [np, nt] = [polys.length, texts.length];
    polys.push(...g.polys);
    texts.push(...g.texts);
    tagUnit(`weld:${placed}`, polys, np, texts, nt); // značka svaru jako jednotka listu (R19)
    placed++;
  }
  // ruční značky bez umístění: seznam vlevo dole
  if (legend.length) {
    let y = bounds.bottom - 4 - (legend.length - 1) * 5;
    texts.push({ x: bounds.left + 2, y: y - 5, s: tr("Svary:"), size: 2.5, bold: true, layer: "text" });
    for (const m of legend) {
      texts.push({ x: bounds.left + 2, y, s: `${m.label}: ${symbolText(m.sym)}`, size: 2.5, layer: "text" });
      y += 5;
    }
  }
  return { placed, legend: legend.length };
}
