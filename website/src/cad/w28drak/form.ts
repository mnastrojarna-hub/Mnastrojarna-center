/** LT28-07 – okno Drak letadla: popis z políček ↔ text příkazu `drak …`, náhled ve třech pohledech bez jádra. */
import { tr } from "../i18n";
import { cutAt, spanOf, stations, type Craft, type V3 } from "./craft";
import { pointsOf } from "./foil";
import { hingeOf } from "./solids";

const n = (v: number) => String(Math.round(v * 1000) / 1000);
const P = (p: V3) => p.map(n).join(" ");
const q = (s: string) => `"${s.replace(/["„“;]/g, "'")}"`;

/** popis zpět na text příkazu – okno i protokol tak mají totéž zadání */
export function craftText(c: Craft): string {
  const out: string[] = [q(c.name)];
  if (c.material !== "hlinik") out.push(`materiál ${c.material}`);
  for (const f of Object.values(c.foils)) if (!/^\d{4}$/.test(f.id)) out.push(f.naca ? `profil ${f.id} ${f.naca}` : `profil ${f.id} body ${pointsOf(f).map(([x, z]) => `${x.toFixed(5)} ${z.toFixed(5)}`).join(" ")}`);
  const b = c.body;
  if (b) out.push(b.shape ? `trup délka ${n(b.shape.len)} šířka ${n(b.shape.w)} výška ${n(b.shape.h)} příď ${n(b.shape.nose)} záď ${n(b.shape.tail)} stěna ${n(b.skin)}` : `trup řezy ${b.rings.map((r) => `${n(r.x)} ${n(r.w)} ${n(r.h)} ${n(r.z)}`).join(" / ")} stěna ${n(b.skin)}`);
  for (const f of c.surfs) {
    out.push(`${{ wing: "křídlo", htail: "vop", vtail: "sop" }[f.kind]} v ${P(f.at)} hloubka ${n(f.chord)} profil ${f.foil} nastavení ${n(f.twist)} stěna ${n(f.skin)}`);
    for (const g of f.segs) out.push(`úsek ${n(g.len)} hloubka ${n(g.chord)} šíp ${n(g.sweep)}${f.kind === "vtail" ? "" : ` vzepětí ${n(g.dihedral)} kroucení ${n(g.twist)}`} profil ${g.foil}`);
  }
  for (const { box: b } of c.surfs) if (b) out.push(`nosníky ${n(b.front)} ${n(b.rear)} stojina ${n(b.web)} pásnice ${b.cap.map(n).join(" ")} konec ${b.tip.map(n).join(" ")} žebra ${n(b.rib.pitch)} ${n(b.rib.t)}${b.str ? ` podélníky ${n(b.str.pitch)} ${n(b.str.A)}` : ""}`);
  for (const x of c.ctrls) out.push(`${{ flap: "klapka", aileron: "křidélko", elevator: "výškovka", rudder: "směrovka" }[x.kind]} ${q(x.id)} od ${n(x.from)} do ${n(x.to)} hloubka ${n(x.depth)} meze ${n(x.min)} ${n(x.max)}${x.skin ? ` stěna ${n(x.skin)}` : ""}${x.defl ? ` výchylka ${n(x.defl)}` : ""}`);
  for (const p of c.pods) out.push(`gondola ${q(p.id)} v ${P(p.at)} průměr ${n(p.d)} délka ${n(p.len)} stěna ${n(p.skin)} motor ${n(p.engine)}${p.asm ? ` sestava ${q(p.asm)}` : ""}`);
  for (const g of c.gears) out.push(`podvozek ${q(g.id)} v ${P(g.at)} kola ${g.n} kolo ${n(g.d)} ${n(g.w)} ${n(g.wheelKg)} noha ${n(g.leg)}${g.legKg ? ` hmotnost ${n(g.legKg)}` : ""}${g.up ? " zasunutý" : ""}`);
  for (const m of c.masses) out.push(`hmota ${q(m.id)} ${n(m.kg)} v ${P(m.at)}${m.pair ? " souměrně" : ""}`);
  if (c.engines) out.push(`motory [${c.engines.text}]`);
  if (c.systems) out.push("soustavy");
  if (c.cabin) out.push("kabina");
  if (c.detail) out.push(`konstrukce ${c.detail.level} přepážky ${n(c.detail.frame)} podélníky ${n(c.detail.str)}`);
  return out.join("; ");
}

/** políčko okna: cesta v popisu, popisek, jednotka a násobek proti mm nebo kg */
export type FieldDef = { k: string; label: string; unit: string; f?: number; min?: number; step?: number };
const M = { unit: "m", f: 1000, step: 0.1 };
const xyz = (): FieldDef[] => [{ k: "at.0", label: tr("Poloha X od přídě"), ...M }, { k: "at.1", label: tr("Poloha Y doprava"), ...M, min: 0 }, { k: "at.2", label: tr("Poloha Z nahoru"), ...M }];
export const FIELDS = {
  body: (): FieldDef[] => [{ k: "len", label: tr("Délka"), ...M, min: 0.5 }, { k: "w", label: tr("Šířka"), ...M, min: 0.05 }, { k: "h", label: tr("Výška"), ...M, min: 0.05 }, { k: "nose", label: tr("Délka přídě"), ...M, min: 0.05 }, { k: "tail", label: tr("Délka zádě"), ...M, min: 0.05 }],
  surf: (): FieldDef[] => [...xyz(), { k: "chord", label: tr("Hloubka u kořene"), ...M, min: 0.02 }, { k: "twist", label: tr("Úhel nastavení"), unit: "°", step: 0.5 }, { k: "skin", label: tr("Tloušťka stěny"), unit: "mm", min: 0.3, step: 0.5 }],
  seg: (v: boolean): FieldDef[] => [{ k: "len", label: tr("Délka úseku"), ...M, min: 0.05 }, { k: "chord", label: tr("Hloubka na konci"), ...M, min: 0.02 }, { k: "sweep", label: tr("Šíp náběžné hrany"), unit: "°", step: 1 }, ...(v ? [] : [{ k: "dihedral", label: tr("Vzepětí"), unit: "°", step: 0.5 }, { k: "twist", label: tr("Kroucení na konci"), unit: "°", step: 0.5 }])],
  box: (): FieldDef[] => [{ k: "front", label: tr("Přední nosník (podíl hloubky)"), unit: "%", min: 5 }, { k: "rear", label: tr("Zadní nosník (podíl hloubky)"), unit: "%", min: 20 }, { k: "web", label: tr("Stojina"), unit: "mm", min: 0.3, step: 0.5 }, { k: "cap.0", label: tr("Pásnice u trupu: šířka"), unit: "mm", min: 3, step: 5 }, { k: "cap.1", label: tr("Pásnice u trupu: tloušťka"), unit: "mm", min: 0.5, step: 0.5 }, { k: "tip.0", label: tr("Pásnice na konci: šířka"), unit: "mm", min: 3, step: 5 }, { k: "tip.1", label: tr("Pásnice na konci: tloušťka"), unit: "mm", min: 0.5, step: 0.5 }, { k: "rib.pitch", label: tr("Rozteč žeber"), unit: "mm", min: 50, step: 50 }, { k: "rib.t", label: tr("Tloušťka žebra"), unit: "mm", min: 0.3, step: 0.5 }, { k: "str.pitch", label: tr("Rozteč podélníků"), unit: "mm", min: 20, step: 10 }, { k: "str.A", label: tr("Plocha podélníku"), unit: "mm²", min: 1, step: 10 }],
  ctrl: (): FieldDef[] => [{ k: "from", label: tr("Začátek (podíl délky)"), unit: "%", min: 0 }, { k: "to", label: tr("Konec (podíl délky)"), unit: "%", min: 0 }, { k: "depth", label: tr("Hloubka (podíl tětivy)"), unit: "%", min: 8 }, { k: "defl", label: tr("Výchylka"), unit: "°", step: 1 }, { k: "min", label: tr("Krajní výchylka −"), unit: "°" }, { k: "max", label: tr("Krajní výchylka +"), unit: "°" }],
  pod: (): FieldDef[] => [...xyz(), { k: "d", label: tr("Průměr"), ...M, min: 0.1 }, { k: "len", label: tr("Délka"), ...M, min: 0.15 }, { k: "skin", label: tr("Tloušťka stěny"), unit: "mm", min: 0.5 }, { k: "engine", label: tr("Hmotnost motoru"), unit: "t", f: 1000, min: 0, step: 0.1 }],
  gear: (): FieldDef[] => [...xyz(), { k: "n", label: tr("Kol na noze"), unit: "", min: 2, step: 2 }, { k: "d", label: tr("Průměr kola"), unit: "mm", min: 50, step: 10 }, { k: "w", label: tr("Šířka kola"), unit: "mm", min: 20, step: 10 }, { k: "wheelKg", label: tr("Hmotnost kola"), unit: "kg", min: 0.05 }, { k: "leg", label: tr("Průměr nohy"), unit: "mm", min: 10, step: 10 }],
  mass: (): FieldDef[] => [{ k: "kg", label: tr("Hmotnost"), unit: "t", f: 1000, min: 0, step: 0.1 }, ...xyz()],
};
export const getAt = (o: object, k: string): number => k.split(".").reduce<unknown>((v, p) => (v as Record<string, unknown>)[p], o) as number;
export function setAt<T extends object>(o: T, k: string, v: number): T {
  const [a, b] = k.split(".");
  const r = o as Record<string, unknown>;
  if (b !== undefined && !Array.isArray(r[a])) return { ...o, [a]: { ...(r[a] as object), [b]: v } } as T;
  return { ...o, [a]: b === undefined ? v : (r[a] as number[]).map((x, i) => (i === Number(b) ? v : x)) } as T;
}

// vzhled přímo na čarách: <style> uvnitř SVG by v okně přebarvil ikony celé stránky
const LOOK: Record<string, string> = { b: 'fill="#eef1f4"', w: 'fill="#dfe6ee" fill-opacity=".7"', c: 'fill="#e03930" fill-opacity=".35" stroke="#e03930"', p: 'fill="#c9d1da"', g: 'stroke="#6c6d6f"' };
/** náhled: půdorys, bokorys a čelní pohled v jednom měřítku */
export function previewSvg(c: Craft, width = 420): string {
  type L = { p: [number, number][]; cls: string; close?: boolean };
  const top: L[] = [];
  const side: L[] = [];
  const front: L[] = [];
  if (c.body) {
    const r = c.body.rings;
    top.push({ p: [...r.map((v): [number, number] => [v.x, v.w / 2]), ...[...r].reverse().map((v): [number, number] => [v.x, -v.w / 2])], cls: "b", close: true });
    side.push({ p: [...r.map((v): [number, number] => [v.x, v.z + v.h / 2]), ...[...r].reverse().map((v): [number, number] => [v.x, v.z - v.h / 2])], cls: "b", close: true });
    const big = r.reduce((a, b) => (b.w > a.w ? b : a));
    front.push({ p: Array.from({ length: 37 }, (_, i): [number, number] => [(big.w / 2) * Math.cos((i * Math.PI) / 18), big.z + (big.h / 2) * Math.sin((i * Math.PI) / 18)]), cls: "b" });
  }
  for (const f of c.surfs) {
    const sts = stations(c, f);
    const le = sts.map((s) => s.le);
    const te = sts.map((s): V3 => [s.le[0] + s.chord, s.le[1], s.le[2]]);
    const loop = [...le, ...[...te].reverse()];
    if (f.kind === "vtail") {
      side.push({ p: loop.map((p) => [p[0], p[2]]), cls: "w", close: true });
      front.push({ p: le.map((p) => [p[1], p[2]]), cls: "w" });
      top.push({ p: [[le[0][0], 0], [te[te.length - 1][0], 0]], cls: "w" });
    } else
      for (const m of [1, -1]) {
        top.push({ p: loop.map((p) => [p[0], m * p[1]]), cls: "w", close: true });
        front.push({ p: le.map((p) => [m * p[1], p[2]]), cls: "w" });
        if (m > 0) side.push({ p: [le[0], le[le.length - 1], te[te.length - 1], te[0]].map((p) => [p[0], p[2]]), cls: "w", close: true });
      }
    for (const x of c.ctrls.filter((o) => o.on === f.kind)) {
      const h = hingeOf(c, x);
      const L = spanOf(f);
      const [a, b] = [x.from, x.to].map((t) => cutAt(sts, (t / 100) * L));
      const end = h.a.map((v, i) => v + (h.dir[i] * (b.s - a.s)) / Math.abs(f.kind === "vtail" ? h.dir[2] : h.dir[1])) as V3;
      const pts: V3[] = [h.a, end, [b.le[0] + b.chord, b.le[1], b.le[2]], [a.le[0] + a.chord, a.le[1], a.le[2]]];
      if (f.kind === "vtail") side.push({ p: pts.map((p) => [p[0], p[2]]), cls: "c", close: true });
      else for (const m of [1, -1]) top.push({ p: pts.map((p) => [p[0], m * p[1]]), cls: "c", close: true });
    }
  }
  const box = (x0: number, x1: number, y0: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const circ = (x: number, y: number, r: number): [number, number][] => Array.from({ length: 25 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 12), y + r * Math.sin((i * Math.PI) / 12)]);
  for (const p of c.pods) for (const m of p.at[1] ? [1, -1] : [1]) {
    top.push({ p: box(p.at[0], p.at[0] + p.len, m * p.at[1] - p.d / 2, m * p.at[1] + p.d / 2), cls: "p", close: true });
    front.push({ p: circ(m * p.at[1], p.at[2], p.d / 2), cls: "p" });
    if (m > 0) side.push({ p: box(p.at[0], p.at[0] + p.len, p.at[2] - p.d / 2, p.at[2] + p.d / 2), cls: "p", close: true });
  }
  for (const g of c.gears.filter((x) => !x.up)) {
    for (let i = 0; i < g.n / 2; i++) side.push({ p: circ(g.at[0] + (i - (g.n / 2 - 1) / 2) * g.d * 1.12, g.at[2], g.d / 2), cls: "g" });
    for (const m of g.at[1] ? [1, -1] : [1]) front.push({ p: box(m * g.at[1] - g.leg / 2 - g.w, m * g.at[1] + g.leg / 2 + g.w, g.at[2] - g.d / 2, g.at[2] + g.d / 2), cls: "g", close: true });
  }
  const ext = (ls: L[]) => {
    const p = ls.flatMap((l) => l.p);
    return p.length ? [Math.min(...p.map((v) => v[0])), Math.max(...p.map((v) => v[0])), Math.min(...p.map((v) => v[1])), Math.max(...p.map((v) => v[1]))] : [0, 1, 0, 1];
  };
  const [T, S, F] = [ext(top), ext(side), ext(front)];
  const w = Math.max(T[1] - T[0], S[1] - S[0], F[1] - F[0]);
  const k = (width - 16) / w;
  let y = 8;
  const draw = (ls: L[], e: number[], label: string): string => {
    const h = (e[3] - e[2]) * k;
    const x0 = (width - (e[1] - e[0]) * k) / 2;
    const s = ls.map((l) => `<path ${LOOK[l.cls]} d="${l.p.map((p, i) => `${i ? "L" : "M"}${(x0 + (p[0] - e[0]) * k).toFixed(1)} ${(y + (e[3] - p[1]) * k).toFixed(1)}`).join("")}${l.close ? "Z" : ""}"/>`).join("");
    const t = `<text x="6" y="${(y + 9).toFixed(1)}" font-family="Roboto,sans-serif" font-size="10" stroke="none" fill="#5b6776">${label}</text>`;
    y += h + 14;
    return s + t;
  };
  const body = draw(top, T, tr("shora")) + draw(side, S, tr("z boku")) + draw(front, F, tr("zepředu"));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y.toFixed(0)}" width="${width}" height="${y.toFixed(0)}" role="img" fill="none" stroke="#26303b" stroke-width="1">${body}</svg>`;
}
