/** zkušební sestava pro kontrolu kolizí: buňky nástroje z desky, kolíků a vložek (jen testy) */
import type { CadDoc, Feature } from "../types";

export const part = (name: string, features: Partial<Feature>[]) => ({ app: "mnastrojarna-cad", version: 2, name, kind: "part", material: "ocel", features }) as unknown as CadDoc;
export const box = (id: string, position: number[], size: number[], mode = "new") => ({ id, name: id, type: "box", size, position, centered: false, mode }) as Partial<Feature>;
export const cyl = (id: string, position: number[], radius: number, height: number, mode = "new") => ({ id, name: id, type: "cylinder", radius, height, position, axis: "Z", mode }) as Partial<Feature>;
export const comp = (id: string, doc: CadDoc, position: number[], rotation = [0, 0, 0]) => ({ id, name: `${doc.name} ${id}`, source: { kind: "part", doc }, placement: { position, rotation } });

/** buňky nástroje: deska s 6 děrami, 6 kolíků (vůle 0,1 / dosednutí / přesah), 6 šroubů s hlavou, vložky natočené */
export function tool(cells: number, variants = 6, holes = 0): CadDoc {
  const HX = [20, 60, 100, 20, 60, 100];
  const HY = [20, 20, 20, 60, 60, 60];
  const comps: unknown[] = [];
  for (let c = 0; c < cells; c++) {
    const v = c % variants;
    const ox = (c % 6) * 130;
    const oy = Math.floor(c / 6) * 90;
    const plate = part(`Deska ${v}`, [box("b", [0, 0, 0], [125, 85, 20 + v]), ...HX.map((x, i) => cyl(`d${i}`, [x, HY[i], -1], 5, 40, "cut")), ...Array.from({ length: holes }, (_, i) => cyl(`m${i}`, [6 + (i % 23) * 5, 32 + Math.floor(i / 23) * 5, -1], 1.6, 40, "cut"))]);
    comps.push(comp(`p${c}`, plate, [ox, oy, 0]));
    HX.forEach((x, i) => {
      // kolík 3 má každou třetí buňku přesah 0,2 mm (skutečná kolize), jinak vůle 0,1 mm
      const r = i === 3 && c % 3 === 0 ? 5.2 : i > 3 ? 4 : 4.9; // i > 3: vůle 1 mm – rozhodne síť
      comps.push(comp(`k${c}_${i}`, part(`Kolík ${r}`, [cyl("c", [0, 0, 0], r, 18), cyl("h", [0, 0, 18], 3, 6, "add")]), [ox + x, oy + HY[i], 1]));
    });
    for (let i = 0; i < 6; i++) comps.push(comp(`v${c}_${i}`, part(`Vložka ${i % 3}`, [box("a", [-6, -6, 0], [12, 12, 10 + (i % 3)]), cyl("o", [0, 0, -1], 3, 30, "cut")]), [ox + 40 + (i % 3) * 20, oy + 30 + Math.floor(i / 3) * 14, 20 + v], [0, 0, 15 * i]));
  }
  return { app: "mnastrojarna-cad", version: 2, name: "Nástroj", kind: "assembly", material: "ocel", features: [], components: comps } as unknown as CadDoc;
}
