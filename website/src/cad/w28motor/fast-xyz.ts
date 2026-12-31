/**
 * Vlna 28 (VE28-13): rychlé čtení bodu nebo vektoru jádra. `p.X(), p.Y(), p.Z()` jsou tři volání přes rozhraní jádra; výpočty,
 * které čtou statisíce bodů (zpřesnění průsečnic, objem hladkých ploch), v nich trávily polovinu času. `gp_Pnt` i `gp_Vec` jsou
 * v paměti tři čísla za sebou – přečtou se rovnou. Uspořádání se při prvním použití ověří na známých hodnotách; kdyby se jádro
 * změnilo, čte se dál bezpečnou cestou.
 */
import * as r from "replicad";
import type { Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

type Triple = { X(): number; Y(): number; Z(): number };
type Kernel = { wasmMemory?: { buffer: ArrayBuffer }; gp_Pnt: new (x: number, y: number, z: number) => Triple & { delete(): void }; gp_Vec: new (x: number, y: number, z: number) => Triple & { delete(): void } };

const slow = (p: Triple): Vec3 => [p.X(), p.Y(), p.Z()];
const PROBE = [1.25, -7e-9, 3e11] as const;
/** kde má obal objektu jádra adresu v paměti: názvy vlastností jsou v sestaveném jádře zkrácené, najdou se podle známých hodnot */
function addressPath(p: object, view: Float64Array): [string, string] | null {
  for (const [a, x] of Object.entries(Object.getOwnPropertyDescriptors(p)))
    if (x.value && typeof x.value === "object")
      for (const [b, y] of Object.entries(Object.getOwnPropertyDescriptors(x.value as object))) {
        const n = y.value as unknown;
        if (typeof n === "number" && n > 0 && n % 8 === 0 && PROBE.every((v, k) => view[n / 8 + k] === v)) return [a, b];
      }
  return null;
}
const known = new WeakMap<object, (p: Triple) => Vec3>();

/** čtečka souřadnic pro běžící jádro */
export function xyzReader(): (p: Triple) => Vec3 {
  const oc = r.getOC() as unknown as Kernel;
  const old = known.get(oc);
  if (old) return old;
  let read = slow;
  try {
    const mem = oc.wasmMemory;
    if (mem) {
      let view = new Float64Array(mem.buffer);
      const paths = [oc.gp_Pnt, oc.gp_Vec].map((K) => {
        const p = new K(...PROBE);
        try {
          if (view.length === 0 || view.buffer !== mem.buffer) view = new Float64Array(mem.buffer);
          return addressPath(p, view);
        } finally {
          p.delete();
        }
      });
      const [a, b] = paths[0] ?? ["", ""];
      if (a && paths[1]?.[0] === a && paths[1][1] === b)
        read = (p) => {
          // paměť jádra se mohla zvětšit – starý pohled pak má nulovou délku
          if (view.length === 0 || view.buffer !== mem.buffer) view = new Float64Array(mem.buffer);
          const i = (p as unknown as Record<string, Record<string, number>>)[a][b] >>> 3;
          return [view[i], view[i + 1], view[i + 2]];
        };
    }
  } catch (bug0) {
    noteBug(bug0, "fast-xyz.xyzReader");
  }
  known.set(oc, read);
  return read;
}

/**
 * Čtečka bodu v rovině: `gp_Pnt2d` jsou dvě čísla za sebou na stejném místě obalu jako `gp_Pnt`. `null` = rychlé čtení nejde,
 * volající použije `X()` a `Y()`.
 */
export function xyReader(): ((p: object) => Vec3) | null {
  const read = xyzReader();
  if (read === slow) return null;
  const P = (r.getOC() as unknown as { gp_Pnt2d: new (x: number, y: number) => { delete(): void } }).gp_Pnt2d;
  const p = new P(PROBE[0], PROBE[1]);
  try {
    const [x, y] = read(p as never);
    return x === PROBE[0] && y === PROBE[1] ? (read as (p: object) => Vec3) : null;
  } finally {
    p.delete();
  }
}
