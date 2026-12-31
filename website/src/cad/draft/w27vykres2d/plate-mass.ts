/** Hmotnost plechu z výkresu: plocha obrysu bez děr × tloušťka × hustota materiálu (DD27-11, druhá dávka). */
import { MATERIALS, massKg } from "@/lib/mesh-metrics";
import { tr } from "../../i18n";
import { designationPatch } from "../../material-designation";
import { gradeDensity } from "../../mass-model";
import { registerCommand, type CmdGen } from "../commands";
import { unitMm } from "../layout/util";
import { spaceEntities, type DraftModel, type Vec2 } from "../model";
import { measureArea, shopNumber, type Measurement } from "./measure";

let last = { t: 5, mat: "ocel" };
/** hustota podle názvu třídy („ocel“) nebo označení („1.4301“, „S235JR“, „EN AW-6082“) */
export function materialOf(text: string): { id: string; label: string; density: number } | null {
  const p = designationPatch(text);
  const m = MATERIALS.find((x) => x.id === p.material);
  return m ? { id: m.id, label: p.materialName ?? m.label, density: gradeDensity(m.id, p.materialName) } : null;
}
export const kgText = (kg: number) => (kg < 1 ? `${shopNumber(kg * 1000, kg < 0.01 ? 2 : 0)} g` : `${shopNumber(kg, kg < 100 ? 2 : 1)} kg`);

export function plateMass(m: DraftModel, list: Parameters<typeof measureArea>[1], p: Vec2, t: number, mat: NonNullable<ReturnType<typeof materialOf>>): Measurement | null {
  const a = measureArea(m, list, p);
  if (!a) return null;
  const u = unitMm(m);
  const kg = massKg(a.value * u * u * t, mat.density);
  return { ...a, kind: "mass", value: kg, label: tr("Hmotnost plechu"), text: kgText(kg), rows: [[tr("materiál"), mat.label], [tr("tloušťka"), `${shopNumber(t)} mm`], [tr("plocha"), a.text], ...a.rows] };
}

registerCommand({
  id: "PLATEMASS",
  names: { cs: ["hmotnost-plechu", "hmotnost"], en: ["platemass", "sheetmass"], de: ["blechgewicht", "gewicht"] },
  group: "inquiry",
  readonly: true,
  desc: () => tr("hmotnost plechu z výkresu: tloušťka, materiál a klik dovnitř obrysu; otvory odečte a víc kusů sečte"),
  usage: () => tr("hmotnost 10 ocel 60,40 | hmotnost 5 1.4301 60,40 200,40"),
  run: function* (c): CmdGen {
    const t = yield { k: "dist", msg: tr("Tloušťka plechu v mm"), def: last.t, min: 1e-6 };
    if (t.k !== "num") return;
    let mat: ReturnType<typeof materialOf> = null;
    while (!mat) {
      const x = yield { k: "text", msg: tr("Materiál (název nebo označení, třeba S235 nebo 1.4301)"), def: last.mat, choices: MATERIALS.slice(0, 7).map((m) => ({ v: m.id, label: m.label })) };
      if (x.k !== "text") return;
      mat = materialOf(x.s);
      if (!mat) c.reject(tr("u materiálu „{0}“ neznám hustotu – vyberte druh: {1}", x.s, MATERIALS.slice(0, 7).map((m) => m.label).join(", ")));
      else last = { t: t.v, mat: x.s.trim() };
    }
    const all: Measurement[] = [];
    for (;;) {
      const p = yield { k: "point", msg: tr("Klikněte dovnitř obrysu plechu"), none: all.length > 0 };
      if (p.k !== "point") break;
      const r = plateMass(c.tx.model, spaceEntities(c.tx.model, c.session.space) ?? c.tx.model.entities, p.p, t.v, mat);
      if (!r) {
        c.reject(tr("Místo není uvnitř uzavřeného obrysu – klikněte dovnitř tvaru"));
        continue;
      }
      all.push(r);
      const sum = all.reduce((s, x) => s + x.value, 0);
      if (all.length > 1) r.rows = [[tr("celkem {0} kusů", all.length), kgText(sum)], ...r.rows];
      c.out("measurements", all);
      c.out("mass", { kg: sum, pieces: all.length, thickness: t.v, material: mat.id, density: mat.density });
      c.log(`✓ ${r.label}: ${r.text}${r.rows.map(([k, v]) => ` · ${k} ${v}`).join("")}`);
      c.ui?.measured?.(r);
    }
  },
});
