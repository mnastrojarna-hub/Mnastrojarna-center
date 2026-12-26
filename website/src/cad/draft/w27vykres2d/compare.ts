/** Porovnání dvou výkresů (DD27-11): co je stejné, co ubylo a co přibylo – výsledek je nový výkres se třemi vrstvami. */
import { tr } from "../../i18n";
import type { CadDoc } from "../../types";
import { registerCommand, type Choice, type CmdGen } from "../commands";
import { createLayer, isVisible } from "../layers";
import type { DraftEntity, DraftModel } from "../model";
import { mergeDraftInto } from "../io/merge";
import { newDraftModel } from "../doc";
import { DraftTx } from "../tx";

let docs: (() => CadDoc[]) | null = null;
/** odkud vzít ostatní otevřené výkresy (okno 2D výkresu a textové příkazy) */
export const setDraftDocs = (f: (() => CadDoc[]) | null) => void (docs = f);
export const otherDrafts = (m: DraftModel) => (docs?.() ?? []).filter((d) => d.draft && d.draft.id !== m.id);

const rnd = (v: unknown): unknown => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 + 0 : Array.isArray(v) ? v.map(rnd) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, rnd(x)])) : v);
const SKIP = new Set(["id", "layer", "color", "linetype", "ltscale", "lineweight", "style", "grp", "ext", "handle", "block", "hidden", "assoc"]);
/** otisk tvaru prvku: bez vrstvy, barvy a pořadí; úsečka stejně z obou konců; blok podle obsahu, ne podle jména */
export function shapeKey(m: DraftModel, e: DraftEntity, depth = 0): string {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(e)) if (!SKIP.has(k) && v !== undefined) o[k] = rnd(v);
  if (e.type === "line") {
    const p = [rnd(e.a), rnd(e.b)].map((x) => JSON.stringify(x)).sort();
    delete o.a;
    delete o.b;
    o.p = p;
  }
  if (e.type === "insert" && depth < 6) {
    const b = m.blocks?.find((x) => x.name === e.block);
    o.def = b ? [rnd(b.base), b.entities.map((x) => shapeKey(m, x, depth + 1)).sort()] : e.block;
  }
  return JSON.stringify(rnd(o));
}
export type Compared = { same: DraftEntity[]; removed: DraftEntity[]; added: DraftEntity[] };
/** `a` = starší výkres, `b` = nový */
export function compareDrafts(a: DraftModel, b: DraftModel): Compared {
  const m = new Map<string, DraftEntity[]>();
  for (const e of a.entities) {
    if (!isVisible(a, e)) continue;
    const k = shapeKey(a, e);
    const l = m.get(k);
    if (l) l.push(e);
    else m.set(k, [e]);
  }
  const same: DraftEntity[] = [];
  const added: DraftEntity[] = [];
  for (const e of b.entities) {
    if (!isVisible(b, e)) continue;
    const l = m.get(shapeKey(b, e));
    if (l?.length) l.pop(), same.push(e);
    else added.push(e);
  }
  return { same, removed: [...m.values()].flat(), added };
}

export function compareModel(old: DraftModel, now: DraftModel): { model: DraftModel; r: Compared } {
  const r = compareDrafts(old, now);
  const tx = new DraftTx(newDraftModel({ units: now.vars.units }));
  const L: [string, number, DraftEntity[], DraftModel][] = [
    [tr("SHODNE"), 8, r.same, now],
    [tr("ODEBRANE"), 1, r.removed, old],
    [tr("PRIDANE"), 3, r.added, now],
  ];
  for (const [name, color, list, src] of L) {
    tx.setModel((m) => createLayer(m, name, { color, ...(color === 8 ? { lineweight: 0.18 } : { lineweight: 0.5 }) }));
    const rep = mergeDraftInto(tx, { ...src, id: "porovnani", entities: list, layouts: undefined, ext: undefined });
    for (const id of rep.ids) {
      const e = { ...tx.get(id)!, layer: name } as DraftEntity;
      delete e.color;
      delete e.lineweight;
      tx.put(e, true);
    }
  }
  return { model: tx.model, r };
}

registerCommand({
  id: "COMPARE",
  names: { cs: ["porovnat"], en: ["compare"], de: ["vergleichen"] },
  group: "inquiry",
  readonly: true,
  desc: () => tr("porovná otevřený výkres s jiným otevřeným (starším): nový výkres ukáže shodné šedě, odebrané červeně, přidané zeleně"),
  usage: () => tr("porovnat \"deska stará\""),
  run: function* (c): CmdGen {
    const list = otherDrafts(c.tx.model);
    if (!list.length) return c.reject(tr("není s čím porovnat – otevřete i druhý výkres (Soubor → Otevřít) a vraťte se na tuto kartu"));
    const t = yield { k: "text", msg: tr("Se kterým starším výkresem porovnat?"), choices: list.map((d): Choice => ({ v: d.name })) };
    if (t.k !== "text") return;
    const f = (s: string) => s.trim().toLowerCase();
    const d = list.find((x) => f(x.name) === f(t.s)) ?? list.find((x) => f(x.name).includes(f(t.s)));
    if (!d) return c.reject(tr("výkres „{0}“ otevřený není – otevřené: {1}", t.s, list.map((x) => x.name).join(", ")));
    const { model, r } = compareModel(d.draft!, c.tx.model);
    c.out("compare", { same: r.same.length, removed: r.removed.length, added: r.added.length });
    c.log(tr("✓ porovnáno s „{0}“: shodných {1}, odebraných {2}, přidaných {3}", d.name, r.same.length, r.removed.length, r.added.length));
    if (d.draft!.vars.units !== c.tx.model.vars.units) c.log(tr("⚠ výkresy mají různé jednotky ({0} a {1}), porovnávají se čísla tak, jak jsou", d.draft!.vars.units, c.tx.model.vars.units));
    if (!r.removed.length && !r.added.length) return c.log(tr("výkresy jsou stejné"));
    c.out("name", tr("Porovnání {0}", d.name));
    c.out("newModel", model);
  },
});
