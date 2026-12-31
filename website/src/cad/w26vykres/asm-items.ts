/**
 * Vlna 26 (N22-08): položky pozic sestavy (řádek kusovníku → obálky výskytů) – jedna funkce pro engine (`drawExtras`) i okno
 * výkresu. Řádek plochého kusovníku nese id komponent i z podsestav; dřív se hledaly jen v nejvyšší úrovni, takže díl
 * podsestavy pozici na listu nedostal. `group` = podsestava, do které všechny výskyty položky patří (rozdělení pozic do pohledů).
 */
import { matrixToPlacement, type Leaf } from "../asm-flatten";
import { apply3, rotMatrix } from "../assembly";
import type { BalloonItem } from "../drawing";
import type { CadDoc, Vec3 } from "../types";
import { sectionRule } from "./uncut";

type Box3 = [Vec3, Vec3];

type BomRows = readonly { pos: number; name: string; ids: string[] }[];
type BoxOf = (key: string) => Box3 | undefined;
export function balloonItemsOf(doc: CadDoc, bom: BomRows, leaves: readonly Leaf[], boxOf: BoxOf): BalloonItem[] {
  const work = balloonWork(doc, bom, leaves, boxOf);
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}
/** totéž po kouscích: `yield` = místo, kde smí volající předat řízení oknu (VE28-02, tisíce výskytů) */
export function* balloonWork(doc: CadDoc, bom: BomRows, leaves: readonly Leaf[], boxOf: BoxOf): Generator<void, BalloonItem[], void> {
  // výskyt = cesta id listu; položka ho najde podle kteréhokoli článku cesty (díl podsestavy i podsestava jako řádek kusovníku)
  const byId = new Map<string, Leaf[]>();
  for (const l of leaves) {
    if (l.hidden) continue;
    for (const id of new Set(l.id.split("/"))) {
      const a = byId.get(id);
      if (a) a.push(l);
      else byId.set(id, [l]);
    }
  }
  yield;
  const out: BalloonItem[] = [];
  let n = 0;
  for (const r of bom) {
    const per = new Map<string, Box3>();
    const groups = new Set<string>();
    for (const id of new Set(r.ids))
      for (const l of byId.get(id) ?? []) {
        if (++n % 512 === 0) yield;
        const b = boxOf(l.key);
        if (!b) continue;
        const parts = l.id.split("/");
        const occ = parts.slice(0, parts.indexOf(id) + 1).join("/");
        groups.add(parts.length > 1 && occ !== l.topId ? l.path[0] : "");
        const pl = matrixToPlacement(l.matrix);
        const R = rotMatrix(pl.rotation); // jednou na výskyt, ne pro každý roh obálky
        const q = per.get(occ) ?? [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
        for (const x of [b[0][0], b[1][0]])
          for (const y of [b[0][1], b[1][1]])
            for (const z of [b[0][2], b[1][2]])
              for (let k = 0, v = apply3(R, [x, y, z]); k < 3; k++) {
                const w = v[k] + pl.position[k];
                q[0][k] = Math.min(q[0][k], w);
                q[1][k] = Math.max(q[1][k], w);
              }
        per.set(occ, q);
      }
    const boxes = [...per.values()];
    if (!boxes.length) continue;
    const bbox: Box3 = [[0, 1, 2].map((k) => Math.min(...boxes.map((b) => b[0][k]))) as Vec3, [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b[1][k]))) as Vec3];
    const [g] = groups;
    out.push({ pos: r.pos, name: r.name, bbox, boxes, ...(groups.size === 1 && g ? { group: g } : {}), ...sectionRule(doc, r.ids) });
  }
  return out;
}
