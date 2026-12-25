/**
 * Vlna 26 N22-12: kontrola nakupovaného dílu. Objem sám nestačí (motor se zrcadlovou přírubou má objem shodný) – proti modelu
 * dodavatele se porovnají připojovací válce (díry, osazení, hřídele: průměr a osa), obálka a natočení. K tomu totožnost: katalogové
 * číslo, výrobce, revize a odkaz, ze kterých se díl objedná. Čisté funkce (jádro jen dodá válce – compare.ts).
 */
import { apply3, mul3, rotMatrix, type Mat3 } from "../assembly";
import { tr } from "../i18n";
import type { SupplyInfo, Vec3 } from "../types";

/** válcová plocha: poloměr, bod a směr osy */
export type Cyl = { r: number; p: Vec3; d: Vec3 };
export type AttachDiff = {
  /** připojovacích válců v modelu a v referenci, shodných */
  model: number;
  ref: number;
  match: number;
  /** v modelu dodavatele, ale ne v našem (a naopak) */
  missing: Cyl[];
  extra: Cyl[];
  /** rozdíl rozměrů obálky model − reference [mm] */
  size: Vec3;
  /** reference sedí lépe po otočení (°, pořadí X, Y, Z): model je v knihovně pootočený */
  rotated?: Vec3;
};

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.sqrt(dot(a, a));
/** vzdálenost bodu od osy válce */
const off = (c: Cyl, p: Vec3) => {
  const v = sub(p, c.p);
  const k = dot(v, c.d);
  return len([v[0] - k * c.d[0], v[1] - k * c.d[1], v[2] - k * c.d[2]]);
};
const same = (a: Cyl, b: Cyl, tol: number) => Math.abs(a.r - b.r) <= tol && Math.abs(dot(a.d, b.d)) > 1 - 1e-6 && off(a, b.p) <= tol;

/** poloviny a úseky jednoho válce (stejná osa i poloměr) jsou jedna připojovací plocha */
export function mergeCyls(list: readonly Cyl[], tol = 0.01): Cyl[] {
  const out: Cyl[] = [];
  for (const c of list) if (!out.some((x) => same(x, c, tol))) out.push(c);
  return out;
}

function pair(m: readonly Cyl[], r: readonly Cyl[], tol: number): { match: number; missing: Cyl[]; extra: Cyl[] } {
  const left = [...m];
  const missing: Cyl[] = [];
  for (const c of r) {
    const i = left.findIndex((x) => same(x, c, tol));
    if (i < 0) missing.push(c);
    else left.splice(i, 1);
  }
  return { match: r.length - missing.length, missing, extra: left };
}

const ROTS: { rot: Vec3; m: Mat3 }[] = (() => {
  const seen = new Map<string, { rot: Vec3; m: Mat3 }>();
  const E = (rot: Vec3): Mat3 => mul3(rotMatrix([0, 0, rot[2]]), mul3(rotMatrix([0, rot[1], 0]), rotMatrix([rot[0], 0, 0])));
  for (const x of [0, 90, 180, 270]) for (const y of [0, 90, 180, 270]) for (const z of [0, 90, 180, 270]) {
    const m = E([x, y, z]);
    const k = m.map((v) => Math.round(v)).join(",");
    const cost = (r: Vec3) => r.filter(Boolean).length;
    if (!seen.has(k) || cost(seen.get(k)!.rot) > cost([x, y, z])) seen.set(k, { rot: [x, y, z], m });
  }
  return [...seen.values()].filter((q) => q.rot.some(Boolean));
})();

type Box = readonly [Vec3, Vec3];
const mid = (b: Box): Vec3 => [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, (b[0][2] + b[1][2]) / 2];
const dims = (b: Box): Vec3 => [b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]];

export function attachDiff(model: readonly Cyl[], ref: readonly Cyl[], mBox: Box, rBox: Box, tol = 0.1): AttachDiff {
  const m = mergeCyls(model);
  const r = mergeCyls(ref);
  const base = pair(m, r, tol);
  const size = sub(dims(mBox), dims(rBox)).map((v) => Math.round(v * 1e4) / 1e4) as Vec3;
  const out: AttachDiff = { model: m.length, ref: r.length, ...base, size };
  if (!base.missing.length && !base.extra.length && size.every((v) => Math.abs(v) <= tol)) return out;
  const [cm, cr] = [mid(mBox), mid(rBox)];
  let best = base.match;
  for (const q of ROTS) {
    const d = dims(rBox);
    const rd = apply3(q.m, d).map(Math.abs) as Vec3;
    if (!rd.every((v, i) => Math.abs(v - dims(mBox)[i]) <= Math.max(tol, 1e-3 * v))) continue; // obálka po otočení nesedí
    const turned = r.map((c): Cyl => { const p = apply3(q.m, sub(c.p, cr)); return { r: c.r, d: apply3(q.m, c.d), p: [p[0] + cm[0], p[1] + cm[1], p[2] + cm[2]] }; });
    const n = pair(m, turned, tol).match;
    if (n > best || (n === best && n === r.length && !out.rotated && !size.every((v) => Math.abs(v) <= tol))) {
      best = n;
      out.rotated = q.rot;
    }
  }
  return out;
}

export const attachOk = (a: AttachDiff, tol = 0.1): boolean => !a.missing.length && !a.extra.length && a.size.every((v) => Math.abs(v) <= tol);

const n = (v: number) => String(Math.round(v * 1e3) / 1e3 + 0).replace(".", ",");
/** osa a její poloha; souřadnice podél osy se nepíše (bod osy leží i mimo díl – „50; 50; 43“ u dílu vysokého 40 mátlo) */
const cyl = (c: Cyl) => {
  const k = c.d.findIndex((v) => Math.abs(v) > 0.999);
  const at = c.p.map((v, i) => `${"XYZ"[i]} ${n(v)}`).filter((_, i) => i !== k).join("; ");
  return tr("Ø{0} osa {1} v [{2}]", n(2 * c.r), k >= 0 ? "XYZ"[k] : `(${c.d.map(n).join("; ")})`, at);
};
const some = (l: readonly Cyl[]) => l.slice(0, 4).map(cyl).join(", ") + (l.length > 4 ? ` … (${l.length})` : "");

/** řádky zprávy porovnání: připojovací plochy, obálka, natočení */
export function attachLines(a: AttachDiff, tol = 0.1): string[] {
  const out = [tr("Připojovací válce (díry, osazení, hřídele): shodných {0} z {1} v modelu dodavatele, v modelu {2}", a.match, a.ref, a.model)];
  if (a.missing.length) out.push(tr("  v modelu chybí nebo jsou jinde: {0}", some(a.missing)));
  if (a.extra.length) out.push(tr("  v modelu navíc nebo jinde: {0}", some(a.extra)));
  if (a.size.some((v) => Math.abs(v) > tol)) out.push(tr("  obálka se liší o {0} mm (X / Y / Z)", a.size.map((v) => `${v > 0 ? "+" : ""}${n(v)}`).join(" / ")));
  if (a.rotated) out.push(tr("  natočení: modely si odpovídají až po otočení reference X {0}° Y {1}° Z {2}° – díl je v sestavě otočený jinak než u dodavatele", ...a.rotated));
  return out;
}

/** co nakupovanému dílu chybí k objednání a ke zpětnému dohledání */
export function supplyMissing(s: SupplyInfo): string[] {
  return [!s.catalog?.trim() && tr("katalogové číslo"), !s.vendor?.trim() && tr("výrobce"), !s.rev?.trim() && tr("revize modelu"), !s.link?.trim() && tr("odkaz")].filter((x): x is string => !!x);
}
