/** Normalizované díly ve 2D (DD27-11): rozměry ze stejných tabulek jako 3D knihovna, kresba jako blok. */
import { tr } from "../../i18n";
import { BEARINGS, ISO4762, METRIC, NUT, WASHER } from "../../library/tables";
import type { DraftBlock, DraftEntity, DraftModel, NewEntity, Vec2 } from "../model";

export type PartSpec = { size: string; len: number };
export type PartKind = { id: string; words: string[]; label: () => string; norm: string; long?: boolean; sizes: () => string[]; side: (s: PartSpec) => NewEntity[]; top: (s: PartSpec) => NewEntity[] };

const L = (a: Vec2, b: Vec2, x: object = {}): NewEntity => ({ type: "line", a, b, layer: "0", ...x }) as NewEntity;
const C = (r: number, x: object = {}): NewEntity => ({ type: "circle", c: [0, 0], r, layer: "0", ...x }) as NewEntity;
const R = (x0: number, y0: number, x1: number, y1: number, x: object = {}): NewEntity => ({ type: "polyline", closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], layer: "0", ...x }) as NewEntity;
const THIN = { lineweight: 0.25 };
const AX = (n: number) => ({ lineweight: 0.25, linetype: "CENTER", ltscale: Math.max(0.05, Math.min(1, n / 60)) });
const axis = (x0: number, x1: number) => L([x0, 0], [x1, 0], AX(x1 - x0));
const cross = (r: number) => [L([-r, 0], [r, 0], AX(2 * r)), L([0, -r], [0, r], AX(2 * r))];
/** šestihran s rovinami nahoře a dole (otvor klíče s) */
const hex = (s: number): NewEntity => ({ type: "polyline", closed: true, layer: "0", pts: Array.from({ length: 6 }, (_, i) => [(s / Math.sqrt(3)) * Math.cos((i * Math.PI) / 3), (s / Math.sqrt(3)) * Math.sin((i * Math.PI) / 3)] as Vec2) }) as NewEntity;
/** boční pohled na šestihran přes hrany: obdélník a dvě hrany */
const hexSide = (x0: number, x1: number, s: number): NewEntity[] => {
  const e = s / Math.sqrt(3);
  return [R(x0, -e, x1, e), L([x0, e / 2], [x1, e / 2]), L([x0, -e / 2], [x1, -e / 2])];
};
/** dřík se závitem od 0 do l: obrys, tenké čáry malého průměru, konec závitu */
const shank = (d: number, p: number, l: number, b: number): NewEntity[] => {
  const r = d / 2;
  const r1 = (d - 1.2268 * p) / 2;
  const f = Math.min(p, l / 4);
  return [
    { type: "polyline", layer: "0", pts: [[0, r], [l - f, r], [l, r1], [l, -r1], [l - f, -r], [0, -r]] } as NewEntity,
    L([l - f, r], [l - f, -r]),
    L([Math.max(0, l - b), r1], [l, r1], THIN), L([Math.max(0, l - b), -r1], [l, -r1], THIN),
    ...(l > b ? [L([l - b, r], [l - b, -r])] : []),
  ];
};
/** délka závitu ISO 4014 / 4762 */
const thr = (d: number, l: number, socket: boolean) => (socket ? 2 * d + 12 : l <= 125 ? 2 * d + 6 : 2 * d + 12);

export const PART_KINDS: PartKind[] = [
  { id: "sroub", words: ["bolt", "schraube"], label: () => tr("Šroub"), norm: "ISO 4014", long: true, sizes: () => Object.keys(METRIC), side: ({ size, len }) => { const m = METRIC[size]; return [...hexSide(-m.k, 0, m.s), ...shank(m.d, m.p, len, thr(m.d, len, false)), axis(-m.k - 3, len + 3)]; }, top: ({ size }) => { const m = METRIC[size]; return [hex(m.s), C(m.s * 0.475, THIN), ...cross(m.s * 0.7)]; } },
  { id: "imbus", words: ["socket", "zylinderschraube"], label: () => tr("Imbus"), norm: "ISO 4762", long: true, sizes: () => Object.keys(ISO4762), side: ({ size, len }) => { const m = METRIC[size], h = ISO4762[size]; return [R(-h.k, -h.dk / 2, 0, h.dk / 2), ...shank(m.d, m.p, len, thr(m.d, len, true)), axis(-h.k - 3, len + 3)]; }, top: ({ size }) => { const h = ISO4762[size]; return [C(h.dk / 2), hex(h.s), ...cross(h.dk * 0.65)]; } },
  { id: "matice", words: ["nut", "mutter"], label: () => tr("Matice"), norm: "ISO 4032", sizes: () => Object.keys(NUT).filter((k) => METRIC[k]), side: ({ size }) => { const m = METRIC[size], n = NUT[size]; return [...hexSide(0, n.m, m.s), axis(-3, n.m + 3)]; }, top: ({ size }) => { const m = METRIC[size]; return [hex(m.s), C(m.s * 0.475, THIN), C((m.d - 1.0825 * m.p) / 2), { type: "arc", c: [0, 0], r: m.d / 2, a0: 100, a1: 10, layer: "0", ...THIN } as NewEntity, ...cross(m.s * 0.7)]; } },
  { id: "podlozka", words: ["washer", "scheibe"], label: () => tr("Podložka"), norm: "ISO 7089", sizes: () => Object.keys(WASHER), side: ({ size }) => { const w = WASHER[size]; return [R(0, -w.d2 / 2, w.h, w.d2 / 2), axis(-3, w.h + 3)]; }, top: ({ size }) => { const w = WASHER[size]; return [C(w.d2 / 2), C(w.d1 / 2), ...cross(w.d2 * 0.62)]; } },
  { id: "lozisko", words: ["bearing", "lager", "kugellager"], label: () => tr("Ložisko"), norm: "ISO 15", sizes: () => Object.keys(BEARINGS), side: ({ size }) => {
    const b = BEARINGS[size];
    const [r0, r1] = [b.d / 2, b.D / 2];
    const rm = (r0 + r1) / 2;
    const q = (r1 - r0) * 0.3;
    const half = (s: number): NewEntity[] => [R(0, s * r0, b.B, s * r1), { type: "circle", c: [b.B / 2, s * rm], r: q, layer: "0" } as NewEntity, L([0, s * (rm - q * 0.55)], [b.B / 2 - q * 0.835, s * (rm - q * 0.55)]), L([b.B / 2 + q * 0.835, s * (rm - q * 0.55)], [b.B, s * (rm - q * 0.55)]), L([0, s * (rm + q * 0.55)], [b.B / 2 - q * 0.835, s * (rm + q * 0.55)]), L([b.B / 2 + q * 0.835, s * (rm + q * 0.55)], [b.B, s * (rm + q * 0.55)])];
    return [...half(1), ...half(-1), L([0, -r0], [0, r0]), L([b.B, -r0], [b.B, r0]), axis(-4, b.B + 4)];
  }, top: ({ size }) => { const b = BEARINGS[size]; const rm = (b.D + b.d) / 4; const q = ((b.D - b.d) / 2) * 0.17; return [C(b.D / 2), C(b.d / 2), C(rm + q), C(rm - q), ...cross(b.D * 0.58)]; } },
];

/** „M8x30“, „M8“, „6204“; chyba = text s vysvětlením */
export function parsePart(k: PartKind, s0: string): PartSpec | string {
  const m = /^\s*(m?\s*\d+(?:[.,]\d+)?)(?:\s*[x×]\s*(\d+(?:[.,]\d+)?))?\s*$/i.exec(s0);
  const size = (m?.[1] ?? s0).toUpperCase().replace(/\s/g, "").replace(",", ".");
  if (!k.sizes().includes(size)) return tr("{0} „{1}“ v tabulce není – jsou: {2}", k.label(), s0, k.sizes().slice(0, 24).join(", "));
  if (k.long && !m?.[2]) return tr("chybí délka, napište například {0}x30", size);
  return { size, len: m?.[2] ? Number(m[2].replace(",", ".")) : 0 };
}

export function partBlock(m: DraftModel, k: PartKind, s: PartSpec, top: boolean): DraftBlock {
  const name = `${k.norm.replace(" ", "")}-${s.size}${k.long ? `x${s.len}` : ""}-${top ? "SHORA" : "BOK"}`;
  const old = m.blocks?.find((b) => b.name === name);
  if (old) return old;
  const ents = (top ? k.top(s) : k.side(s)).map((e, i) => ({ ...e, id: `n${i + 1}` }) as DraftEntity);
  return { name, desc: `${k.label()} ${s.size}${k.long ? `×${s.len}` : ""} ${k.norm}`, base: [0, 0], entities: ents };
}
