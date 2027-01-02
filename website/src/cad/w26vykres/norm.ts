/**
 * Vlna 26, nálezy A1–A4 a B: porušení norem a čitelnosti, která jdou poznat ze SKUTEČNÉHO souboru (PDF přečtené zpět).
 *
 * List dodá jen to, co z papíru poznat nejde: kde leží součást, která se podélně neřeže, a kde je závit (střed, poloměry).
 * Jestli v nich jsou / nejsou šrafy, tenká 3/4 kružnice, osa přes plný materiál, odkaz přes obrys … se měří z čar stránky.
 */
import { lineDashOf, lineWidthOf, type RbPage } from "../drawing-readback";
import { tr } from "../i18n";
import { segInBox } from "../drawing-overlaps";
import { ringDisorder } from "../w26podsestavy/ring-order";
import type { Vec2 } from "../types";

export type NormFind = { pts: number; text: string; fix: string; /** nález čitelnosti (překryvy, kótování), jinak norma */ key?: "overlaps" | "dims" | "details" | "title" };
/** závit na listu: střed a oba poloměry v mm listu */
export type SheetThread = { c: Vec2; r: number; R: number; view?: string };
export type NormInfo = {
  /** obrysy součástí, které se podélně neřežou */ whole?: { name: string; polys: Vec2[][] }[];
  threads?: SheetThread[];
  /** závit až na dno díry (název, hloubka, nejvýš možná délka závitu) */ deepTaps?: { name: string; depth: number; len: number }[];
  /** číslo pozice → pohled, ke kterému patří */ balloonViews?: Record<string, string>;
  /** díry, které žádný řez neukazuje, a příkaz na doporučený řez */ missed?: { what: string; cmd: string };
};

type Seg = [Vec2, Vec2];
const len = (s: Seg) => Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);
const near = (a: number, b: number, t: number) => Math.abs(a - b) < t;
const segs = (l: Vec2[][]): Seg[] => l.flatMap((p) => p.slice(1).map((q, i): Seg => [p[i], q]));
const inPoly = (q: Vec2, p: readonly Vec2[]): boolean => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > q[1] !== p[j][1] > q[1] && q[0] < ((p[j][0] - p[i][0]) * (q[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};
const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const cross = (a: Seg, b: Seg) => side(a[0], a[1], b[0]) * side(a[0], a[1], b[1]) < 0 && side(b[0], b[1], a[0]) * side(b[0], b[1], a[1]) < 0;
const shrink = (p: Vec2[], d: number): Vec2[] => {
  const c: Vec2 = [p.reduce((n, q) => n + q[0], 0) / p.length, p.reduce((n, q) => n + q[1], 0) / p.length];
  return p.map((q) => [q[0] + Math.sign(c[0] - q[0]) * d, q[1] + Math.sign(c[1] - q[1]) * d]);
};

/** šrafy stránky: samostatné tenké šikmé úsečky */
export function hatchLines(p: RbPage): Seg[] {
  return p.lines.flatMap((l): Seg[] => {
    if (l.length !== 2 || (lineWidthOf(l) ?? 0.18) > 0.24) return [];
    const a = ((Math.atan2(l[1][1] - l[0][1], l[1][0] - l[0][0]) * 180) / Math.PI + 180) % 90;
    return a > 5 && a < 85 ? [[l[0], l[1]]] : [];
  });
}

/** A1: šrafy uvnitř součásti, která se podélně neřeže */
export function hatchedWhole(p: RbPage, whole: NonNullable<NormInfo["whole"]>): string[] {
  const h = hatchLines(p);
  return [...new Set(whole.filter((w) => w.polys.some((o) => {
    const q = shrink(o, 0.4);
    return h.filter((s) => inPoly([(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2], q)).length >= 3;
  })).map((w) => w.name))];
}

/** A2: závity, u kterých v čelním pohledu chybí tenká neuzavřená kružnice druhého průměru */
export function bareThreads(p: RbPage, threads: readonly SheetThread[]): SheetThread[] {
  const thin = segs(p.lines.filter((l) => l.length > 6 && (lineWidthOf(l) ?? 0) > 0 && (lineWidthOf(l) ?? 0) < 0.35));
  return threads.filter((t) => {
    const on = thin.filter((s) => Math.abs(s[0][0] - t.c[0]) < t.R + 0.1 && Math.abs(s[0][1] - t.c[1]) < t.R + 0.1 && s.every((q) => near(Math.hypot(q[0] - t.c[0], q[1] - t.c[1]), t.R, 0.06)));
    const arc = on.reduce((n, s) => n + len(s), 0) / (2 * Math.PI * t.R);
    return arc < 0.65 || arc > 0.95;
  });
}

/** A3: osa vedená plným (šrafovaným) materiálem řezu – prvek, který řez neukazuje. Osy = čerchované čáry stránky. */
export function strayAxes(p: RbPage): number {
  const h = hatchLines(p).filter((s) => len(s) > 1.5);
  if (h.length < 6) return 0;
  const axes = centreLines(p);
  // středy kružnic v řezu: kříž os díry nebo napříč říznutého šroubu není osa v plném materiálu, i když jeho přesah šrafy kříží (LT28-19)
  const round = p.lines.flatMap((l): Vec2[] => {
    if (l.length < 13) return [];
    const [x, y] = [0, 1].map((k) => [Math.min(...l.map((q) => q[k])), Math.max(...l.map((q) => q[k]))]);
    return near(x[1] - x[0], y[1] - y[0], 0.1) ? [[(x[0] + x[1]) / 2, (y[0] + y[1]) / 2]] : [];
  });
  let n = 0;
  for (const a of axes) {
    if (round.some((c) => Math.hypot(c[0] - (a[0][0] + a[1][0]) / 2, c[1] - (a[0][1] + a[1][1]) / 2) < 0.15)) continue;
    // osa souměrnosti rozříznutého plného dílu má šrafy taky, ale prochází celým řezem; osa díry mimo řez je krátká a šrafy ji kříží všude
    const L = len(a);
    const hits = h.filter((s) => cross(s, a)).map((s) => {
      const u: Vec2 = [(a[1][0] - a[0][0]) / L, (a[1][1] - a[0][1]) / L];
      const d1 = side(a[0], a[1], s[0]) / L;
      const d2 = side(a[0], a[1], s[1]) / L;
      const x = s[0][0] + ((s[1][0] - s[0][0]) * d1) / (d1 - d2);
      const y = s[0][1] + ((s[1][1] - s[0][1]) * d1) / (d1 - d2);
      return (x - a[0][0]) * u[0] + (y - a[0][1]) * u[1];
    });
    if (hits.length < 3) continue;
    // osa říznutého čepu na dílu s výstupkem jen na jedné straně: šrafy končí po obou stranách osy stejně daleko (MO28-80);
    // u díry mimo řez běží šrafa od čela k čelu, takže stejně daleko končí jen ta uprostřed
    const even = h.filter((s) => cross(s, a)).filter((s) => Math.abs(side(a[0], a[1], s[0]) + side(a[0], a[1], s[1])) / L < 0.4).length;
    if (even >= 0.5 * hits.length) continue;
    // osa celého rozříznutého dílu (plný čep říznutý kvůli šikmé díře): šrafy souměrně po obou stranách a osa přesahuje na obou koncích
    const uv = h.flat().map((q) => [((q[0] - a[0][0]) * (a[1][0] - a[0][0]) + (q[1] - a[0][1]) * (a[1][1] - a[0][1])) / L, side(a[0], a[1], q) / L]);
    // krajní 4 % se vynechají (šikmé odkazy popisů mají směr šraf)
    const span = (k: 0 | 1): [number, number] => {
      const x = uv.map((q) => q[k]).sort((q, r) => q - r);
      const m = Math.min(x.length >> 2, Math.max(4, Math.floor(0.04 * x.length)));
      return [x[m], x[x.length - 1 - m]];
    };
    const [[u0, u1], [v0, v1]] = [span(0), span(1)];
    if (u0 > 0 && u1 < L && Math.abs(v0 + v1) < 2) continue;
    if (Math.max(...hits) - Math.min(...hits) > 0.6 * L) n++;
  }
  return n;
}

/** osy stránky: tenké čerchované úsečky (vzor čáry přečtený z PDF) */
export const centreLines = (p: RbPage): Seg[] => p.lines.flatMap((l): Seg[] => (l.length === 2 && lineDashOf(l) === 4 && (lineWidthOf(l) ?? 0) < 0.24 ? [[l[0], l[1]]] : []));

const DEV = String.raw`(?:[+−-]\d+(?:[.,]\d+)?|0)`;
/** A4: mezní úchylky psané v řádku za sebou („+0,021/0“) místo nad sebou */
export const inlineDevs = (p: RbPage): string[] => p.texts.map((t) => t.s.trim()).filter((s) => new RegExp(String.raw`(?:^|\s)\(?${DEV}\/${DEV}\)?$`).test(s) && /[+−-]\d/.test(s));

/** A4: značky drsnosti, které nestojí na ploše, na její vynášecí čáře ani na polici odkazu, nebo jejichž odkaz jde přes obrys */
export function strayRough(p: RbPage): string[] {
  const bad: string[] = [];
  const thick = segs(p.lines.filter((l) => (lineWidthOf(l) ?? 0) >= 0.35));
  for (const t of p.texts.filter((x) => /^R[az]\s*\d/.test(x.s.trim()) && Math.abs(x.size - 3) < 0.2)) {
    // hrot značky: lomená čára tří bodů u textu
    const m = p.lines.find((l) => l.length === 3 && Math.hypot(l[2][0] - t.x, l[2][1] - t.y) < 6 && near(Math.hypot(l[1][0] - l[2][0], l[1][1] - l[2][1]), 11.56, 0.2));
    if (!m) {
      bad.push(t.s.trim());
      continue;
    }
    const tip = m[1];
    const on = (s: Seg) => len(s) > 1 && Math.abs(side(s[0], s[1], tip)) / len(s) < 0.15 && (tip[0] - s[0][0]) * (tip[0] - s[1][0]) + (tip[1] - s[0][1]) * (tip[1] - s[1][1]) < 0.05;
    const all = segs(p.lines.filter((l) => l !== m));
    if (thick.some(on)) continue;
    const base = all.find((s) => on(s) && near(len(s), 12, 0.05)) ?? all.find(on);
    if (!base) {
      bad.push(t.s.trim());
      continue;
    }
    // odkaz: úsečka z konce police; na druhém konci musí být plocha a cestou se nesmí protnout obrys
    const lead = all.find((s) => s !== base && len(s) > 1.5 && (base.some((q) => Math.hypot(q[0] - s[1][0], q[1] - s[1][1]) < 0.05) || base.some((q) => Math.hypot(q[0] - s[0][0], q[1] - s[0][1]) < 0.05)));
    if (!lead) continue; // stojí na vynášecí čáře
    const [far, home] = base.some((q) => Math.hypot(q[0] - lead[1][0], q[1] - lead[1][1]) < 0.05) ? [lead[0], lead[1]] : [lead[1], lead[0]];
    const L = len(lead);
    const from: Vec2 = [far[0] + ((home[0] - far[0]) / L) * 0.6, far[1] + ((home[1] - far[1]) / L) * 0.6];
    if (thick.some((s) => cross(s, [from, home]))) bad.push(t.s.trim());
  }
  return bad;
}

/** B6: odkaz popisu (šikmá tenká čára končící u podtržení textu) vedený přes kružnici jiné díry */
export function leadersThroughHoles(p: RbPage): number {
  const circles = p.lines.flatMap((l) => {
    if (l.length < 13 || (lineWidthOf(l) ?? 0) < 0.35 || Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) > 0.2) return [];
    const [x, y] = [l.map((q) => q[0]), l.map((q) => q[1])];
    const c: Vec2 = [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2];
    const r = (Math.max(...x) - Math.min(...x)) / 2;
    return l.every((q) => near(Math.hypot(q[0] - c[0], q[1] - c[1]), r, 0.05 + 0.02 * r)) ? [{ c, r }] : [];
  });
  const flat = segs(p.lines.filter((l) => l.length <= 3)).filter((s) => near(s[0][1], s[1][1], 0.01) && len(s) > 3);
  let n = 0;
  const slant = p.lines.flatMap((l): Seg[] => ((lineWidthOf(l) ?? 0.18) > 0.24 || lineDashOf(l) || l.length > 3 ? [] : segs([l]))).filter((s) => len(s) > 4 && !near(s[0][0], s[1][0], 0.05) && !near(s[0][1], s[1][1], 0.05));
  for (const s of slant) {
    const at = s.findIndex((q) => flat.some((f) => f.some((e) => Math.hypot(e[0] - q[0], e[1] - q[1]) < 0.05)));
    if (at < 0) continue;
    const tip = s[1 - at];
    const L = len(s);
    if (circles.some((o) => {
      if (Math.hypot(o.c[0] - tip[0], o.c[1] - tip[1]) < o.r + 0.3) return false;
      const t = Math.max(0, Math.min(1, ((o.c[0] - s[0][0]) * (s[1][0] - s[0][0]) + (o.c[1] - s[0][1]) * (s[1][1] - s[0][1])) / (L * L)));
      return Math.hypot(s[0][0] + (s[1][0] - s[0][0]) * t - o.c[0], s[0][1] + (s[1][1] - s[0][1]) * t - o.c[1]) < 0.9 * o.r;
    })) n++;
  }
  return n;
}

/** B5: čára kóty vede poznámkou nad razítkem */
export function crossedNotes(p: RbPage): boolean {
  // nadpis řezu „A–A“, přes který vede kótovací čára
  const thin = segs(p.lines);
  const hit = (b: [number, number, number, number]) => thin.some((s) => len(s) > 2 && segInBox(s[0], s[1], b)); // šikmý odkaz jen skutečným průchodem (vlna 27)
  if (p.texts.some((q) => /^[A-Z]–[A-Z]$/.test(q.s.trim()) && q.size >= 4 && hit([q.x + 0.3, q.y - 0.7 * q.size, q.x + 1.6 * q.size, q.y - 0.2]))) return true;
  const t = p.texts.find((q) => q.s.trim() === tr("Rozměry v mm"));
  if (!t) return false;
  const w = t.s.length * t.size * 0.5;
  const b: [number, number, number, number] = [t.x - 0.3, t.y - t.size - 0.3, t.x + w, t.y + 0.5];
  return hit(b);
}

/** B8: řetězec pěti a více kót za sebou v jedné řadě (tolerance se sčítají); `dims` = změřené kóty stránky */
export function longChain(dims: readonly { dir: "h" | "v"; len: number; at: Vec2; dia: boolean; text: string }[]): string[] {
  for (const dir of ["h", "v"] as const) {
    const k = dir === "h" ? 0 : 1;
    const l = dims.filter((d) => d.dir === dir && !d.dia).sort((a, b) => a.at[k] - b.at[k]);
    for (const a of l) {
      const row = l.filter((d) => near(d.at[1 - k], a.at[1 - k], 0.6));
      let run = [row[0]];
      for (const d of row.slice(1)) {
        const e = run[run.length - 1];
        run = near(d.at[k] - e.at[k], (d.len + e.len) / 2, 0.4) ? [...run, d] : [d];
        // stejné rozteče („20 20 20“) jsou řada, ne řetězec různých délek
        if (run.length >= 5 && new Set(run.map((q) => Math.round(q.len * 10))).size > 2) return run.map((q) => q.text);
      }
    }
  }
  return [];
}

/** B9: stejný průměr okótovaný dvakrát místo „2× Ø30“ */
export const twinDias = (dims: readonly { dia: boolean; text: string; dir: "h" | "v" }[]): string[] => {
  const t = dims.filter((d) => d.dia && /^Ø\s*[\d.,]+$/.test(d.text)).map((d) => `${d.dir}|${d.text}`);
  return [...new Set(t.filter((x, i) => t.indexOf(x) !== i))].map((x) => x.slice(2));
};

/** B7: detaily nejsou zleva doprava v pořadí písmen (podle místa písmene na pohledu) */
export function detailOrder(p: RbPage): boolean {
  const T = p.texts.map((t) => ({ t, s: t.s.trim() }));
  const views = T.flatMap((q) => ((m) => (m ? [{ l: m[1], x: q.t.x, y: q.t.y }] : []))(/^(?:DETAIL|EINZELHEIT)\s+([A-Z])\s*\(/i.exec(q.s))).sort((a, b) => a.l.localeCompare(b.l));
  if (views.length < 2) return false;
  const tags = views.map((v) => T.find((q) => q.s === v.l && q.t.size > 4)?.t.x ?? 0);
  // MO28-99: čte se po řádcích – v jedné řadě zleva doprava, další řada stojí níž (B nahoře, C a D pod ním)
  return views.some((v, i) => {
    if (!i) return false;
    const w = views[i - 1];
    return Math.abs(v.y - w.y) < 30 ? v.x <= w.x || tags[i] <= tags[i - 1] : v.y < w.y;
  });
}

/** B10: v poli Materiál je i stav nebo použití („– kalená“, „– vedení“) */
export const materialExtra = (v: string | null): string | null => (v && /\s[–-]\s*\p{L}/u.test(v) ? v : null);

/**
 * B11: čísla pozic nejdou u svého pohledu po směru hodin v řadách (ISO 6433). `views` = pohled pozice; bez něj se list bere jako
 * jeden pohled. Kroužky a čísla jsou z papíru.
 */
export function balloonOrder(p: RbPage, views: Record<string, string> = {}): string | null {
  const rings = p.lines.flatMap((l) => {
    if (l.length < 13) return [];
    const [x, y] = [l.map((q) => q[0]), l.map((q) => q[1])];
    const [w, h] = [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)];
    return near(w, h, 0.1) && w > 5 && w < 12 ? [{ c: [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2] as Vec2, r: w / 2 }] : [];
  });
  const b = rings.flatMap((o) => {
    const t = p.texts.find((q) => /^\d{1,3}$/.test(q.s.trim()) && Math.hypot(q.x - o.c[0], q.y - q.size * 0.35 - o.c[1]) < 0.6 * o.r);
    return t ? [{ n: Number(t.s.trim()), c: o.c }] : [];
  }).sort((q, r) => q.n - r.n);
  if (b.length < 2 || b.length > 8) return null; // víc pozic obíhá pohled dokola
  const groups = new Map<string, typeof b>();
  for (const q of b) groups.set(views[q.n] ?? "", [...(groups.get(views[q.n] ?? "") ?? []), q]);
  return [...groups.values()].flatMap((g) => ringDisorder(g) ?? []).join(" · ") || null;
}

/** čáru kreslí program sám a list je spočítaný z nynějšího modelu – přepočet dá totéž, rada ho proto neposílá dokola (AU28-07) */
const noCommand = (what: string): string => tr("čáru kreslí MCAD sám, příkazem ji opravit nejde – nahlaste: nahlásit \"{0}\"", what);

export function normFinds(p: RbPage, x: NormInfo, dims: Parameters<typeof longChain>[0] = [], material: string | null = null, assembly = false): NormFind[] {
  const out: NormFind[] = [];
  const hw = hatchedWhole(p, x.whole ?? []);
  if (hw.length) out.push({ pts: 6, text: tr("součást šrafovaná v podélném řezu, ač se podélně neřeže (ISO 128): {0}", hw.join(", ")), fix: tr("sestava komponenta \"{0}\" řez ne", hw[0]) });
  const bt = bareThreads(p, x.threads ?? []);
  if (bt.length) out.push({ pts: 6, text: tr("závit bez tenké 3/4 kružnice druhého průměru (ISO 6410): {0}×", bt.length), fix: noCommand(tr("závit bez tenké kružnice")) });
  const ax = strayAxes(p);
  if (ax) out.push({ pts: 6, text: tr("osa v plném materiálu řezu – díra, kterou řez neprochází: {0}×", ax), fix: noCommand(tr("osa v plném materiálu řezu")) });
  for (const d of (x.deepTaps ?? []).slice(0, 1)) out.push({ pts: 3, text: tr("{0}: závit až na dno díry {1} mm nejde vyříznout – chybí hloubka předvrtání (závit nejvýš asi {2})", d.name, d.depth, d.len), fix: `upravit "${d.name}" threadDepth=${d.len}` });
  if (x.missed) out.push({ pts: 2, text: tr("řez neukazuje díry: {0} – doplňte lomený nebo další řez", x.missed.what), fix: x.missed.cmd });
  const dv = inlineDevs(p);
  if (dv.length) out.push({ pts: 3, text: tr("mezní úchylky v řádku místo nad sebou: {0}", dv.slice(0, 3).join(", ")), fix: "výkres auto" });
  const ro = strayRough(p);
  if (ro.length) out.push({ pts: 6, text: tr("značka drsnosti nestojí na ploše, nebo její odkaz jde přes obrys: {0}", ro.join(", ")), fix: "výkres auto" });
  const lh = leadersThroughHoles(p);
  if (lh) out.push({ key: "overlaps", pts: 4, text: tr("odkaz popisu vede přes jinou díru: {0}×", lh), fix: "výkres auto" });
  if (crossedNotes(p)) out.push({ key: "overlaps", pts: 4, text: tr("kóta vede poznámkou nad razítkem nebo nadpisem řezu"), fix: "výkres auto" });
  const ch = longChain(dims);
  if (ch.length) out.push({ key: "dims", pts: 4, text: tr("řetězec kót {0} sčítá tolerance – kótujte od čela nebo dosedacího osazení", ch.join(" | ")), fix: "výkres auto" });
  const tw = twinDias(dims);
  if (tw.length) out.push({ key: "dims", pts: 3, text: tr("stejný průměr je okótovaný vícekrát ({0}) – stačí jednou s počtem „2× …“", tw.join(", ")), fix: "výkres auto" });
  if (detailOrder(p)) out.push({ key: "details", pts: 3, text: tr("detaily nejdou zleva doprava v pořadí písmen"), fix: "výkres auto" });
  const mx = materialExtra(material);
  if (mx) out.push({ key: "title", pts: 3, text: tr("v poli Materiál je i stav nebo použití: {0}", mx), fix: 'výkres razítko materiál="…"' });
  const bo = assembly ? balloonOrder(p, x.balloonViews) : null;
  if (bo) out.push({ key: "details", pts: 3, text: tr("pozice nejsou v řadě podle čísel: {0}", bo), fix: "výkres auto" });
  return out;
}
