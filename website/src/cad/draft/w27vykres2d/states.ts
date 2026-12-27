/** Pojmenované pohledy a uložené stavy vrstev: uložit, vrátit, smazat – tlačítkem i textem. */
import { tr } from "../../i18n";
import { registerCommand, type Choice, type CmdCtx, type CmdGen, type Input, type Prompt } from "../commands";
import type { Box } from "../geom";
import { setSpace } from "../layout/state";
import type { DraftLayer, DraftModel, DraftSpace, Vec2 } from "../model";
import { spaceEntities } from "../model";
import { extents } from "../status";

export type DraftView = { name: string; box: Box; space: DraftSpace };
export type LayerState = { name: string; current: string; layers: DraftLayer[] };
declare module "../model" {
  interface DraftModel {
    /** pojmenované pohledy (VIEW) */
    views?: DraftView[];
    /** uložené stavy vrstev (LAYERSTATE) */
    layerStates?: LayerState[];
  }
}

const f = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const SAVE = ["ulozit", "save", "speichern"];
const DEL = ["smazat", "delete", "loschen", "loeschen"];
const BACK = ["obnovit", "zobrazit", "restore", "show", "wiederherstellen", "zeigen"];

/** společný rozhovor: uložit / vrátit / smazat pojmenovanou položku; `v` = název */
function* named(c: CmdCtx, names: string[], w: { ask: string; save: string; empty: string }): Generator<Prompt, { op: "save" | "back" | "del"; name: string } | null, Input> {
  c.out("names", names);
  const list = names.map((v): Choice => ({ v }));
  const t = yield { k: "text", msg: names.length ? w.ask : w.empty, choices: [{ v: tr("uložit"), label: w.save }, ...list, ...(names.length ? [{ v: tr("smazat"), label: tr("Smazat…") }] : [])], none: true };
  if (t.k !== "text") {
    c.log(names.length ? names.join(", ") : w.empty);
    return null;
  }
  const op = SAVE.includes(f(t.s)) ? "save" : DEL.includes(f(t.s)) ? "del" : "back";
  if (op === "back" && !BACK.includes(f(t.s))) return { op, name: hit(names, t.s) };
  let n = 1;
  while (names.some((x) => f(x) === String(n))) n++;
  const q = yield op === "save" ? { k: "text", msg: tr("Pod jakým názvem?"), def: String(n), choices: list } : { k: "text", msg: tr("Který?"), choices: list };
  if (q.k !== "text" || !q.s.trim()) return null;
  return { op, name: op === "save" ? q.s.trim() : hit(names, q.s) };
}
const hit = (names: string[], s: string): string => {
  const r = names.find((x) => f(x) === f(s)) ?? names.find((x) => f(x).startsWith(f(s)));
  if (!r) throw new Error(names.length ? tr("„{0}“ uložené není – jsou: {1}", s, names.join(", ")) : tr("„{0}“ uložené není, zatím není uložené nic", s));
  return r;
};
const put = <T extends { name: string }>(l: T[] | undefined, x: T): T[] => [...(l ?? []).filter((y) => f(y.name) !== f(x.name)), x];
const drop = <T extends { name: string }>(l: T[] | undefined, n: string): T[] | undefined => {
  const r = (l ?? []).filter((x) => x.name !== n);
  return r.length ? r : undefined;
};

registerCommand({
  id: "VIEW",
  names: { cs: ["uložené-pohledy", "pohledy"], en: ["view", "views"], de: ["ansichten"] },
  alias: ["V"],
  group: "view",
  desc: () => tr("uložené pohledy: uloží, co je právě vidět, pod názvem a jedním klepnutím se k tomu vrátí; textem i okno ze dvou rohů"),
  usage: () => tr("pohledy | pohledy uložit \"Detail A\" 0,0 40,30 | pohledy \"Detail A\" | pohledy smazat \"Detail A\""),
  run: function* (c): CmdGen {
    const list = () => c.tx.model.views ?? [];
    const r = yield* named(c, list().map((v) => v.name), { ask: tr("Který pohled ukázat?"), save: tr("Uložit, co je vidět"), empty: tr("Zatím není uložený žádný pohled.") });
    if (!r) return;
    if (r.op === "del") {
      c.tx.setModel((m) => ({ ...m, views: drop(m.views, r.name) }));
      return c.log(tr("✓ pohled „{0}“ smazán", r.name));
    }
    if (r.op === "back") {
      const v = list().find((x) => x.name === r.name)!;
      if (v.space !== c.session.space && spaceEntities(c.tx.model, v.space)) setSpace(c.session, v.space);
      c.session.zoom = { kind: "window", box: v.box, exact: true };
      c.out("view", v);
      return c.log(tr("✓ pohled „{0}“", v.name));
    }
    let box: Box | null = null;
    if (c.moreInput?.()) {
      const a = yield { k: "point", msg: tr("První roh pohledu") };
      const b = yield { k: "point", msg: tr("Protější roh pohledu") };
      if (a.k !== "point" || b.k !== "point") return;
      const [p, q]: Vec2[] = [a.p, b.p];
      box = { x0: Math.min(p[0], q[0]), y0: Math.min(p[1], q[1]), x1: Math.max(p[0], q[0]), y1: Math.max(p[1], q[1]) };
    } else box = c.ui?.viewBox?.() ?? extents(c.tx.model, c.tx.entities as never);
    if (!box || box.x1 - box.x0 < 1e-9 || box.y1 - box.y0 < 1e-9) return c.reject(tr("není co uložit – výkres je prázdný"));
    const v: DraftView = { name: r.name, box, space: c.session.space };
    c.tx.setModel((m) => ({ ...m, views: put(m.views, v) }));
    c.out("view", v);
    c.log(tr("✓ pohled „{0}“ uložen", v.name));
  },
});

const LOOK = ["on", "frozen", "locked", "plot", "color", "linetype", "lineweight"] as const;
/** vrátí vrstvy do uloženého stavu; vrstvy, které v něm nejsou, zůstanou */
export function applyLayerState(m: DraftModel, s: LayerState): { model: DraftModel; missing: string[]; extra: string[] } {
  const by = new Map(s.layers.map((l) => [l.name, l]));
  const extra: string[] = [];
  const layers = m.layers.map((l) => {
    const o = by.get(l.name);
    by.delete(l.name);
    if (!o) return extra.push(l.name), l;
    const n = { ...l, ...Object.fromEntries(LOOK.map((k) => [k, o[k]])) } as DraftLayer;
    if (!m.linetypes.some((t) => t.name === n.linetype)) n.linetype = l.linetype;
    return n;
  });
  const cur = layers.find((l) => l.name === s.current && !l.frozen) ?? layers.find((l) => l.name === m.vars.clayer && !l.frozen) ?? layers.find((l) => !l.frozen);
  return { model: { ...m, layers, vars: { ...m.vars, clayer: cur?.name ?? m.vars.clayer } }, missing: [...by.keys()], extra };
}

registerCommand({
  id: "LAYERSTATE",
  names: { cs: ["stavy-vrstev", "stavy-hladin"], en: ["layerstate", "layerstates"], de: ["ebenenstatus"] },
  alias: ["LAS"],
  group: "layer",
  desc: () => tr("uloží, které vrstvy jsou vidět, zamčené a tisknou se, i jejich barvy a tloušťky, a jedním klepnutím to vrátí"),
  usage: () => tr("stavy-vrstev | stavy-vrstev uložit Výroba | stavy-vrstev Výroba | stavy-vrstev smazat Výroba"),
  run: function* (c): CmdGen {
    const list = () => c.tx.model.layerStates ?? [];
    const r = yield* named(c, list().map((v) => v.name), { ask: tr("Který stav vrstev vrátit?"), save: tr("Uložit, jak to je teď"), empty: tr("Zatím není uložený žádný stav vrstev.") });
    if (!r) return;
    if (r.op === "del") {
      c.tx.setModel((m) => ({ ...m, layerStates: drop(m.layerStates, r.name) }));
      return c.log(tr("✓ stav vrstev „{0}“ smazán", r.name));
    }
    if (r.op === "save") {
      c.tx.setModel((m) => ({ ...m, layerStates: put(m.layerStates, { name: r.name, current: m.vars.clayer, layers: m.layers }) }));
      return c.log(tr("✓ stav {0} vrstev uložen jako „{1}“", c.tx.model.layers.length, r.name));
    }
    const s = list().find((x) => x.name === r.name)!;
    const a = applyLayerState(c.tx.model, s);
    c.tx.setModel(() => a.model);
    c.log(tr("✓ vrstvy jsou jako ve stavu „{0}“", s.name));
    if (a.missing.length) c.log(tr("⚠ vrstvy, které už ve výkresu nejsou: {0}", a.missing.join(", ")));
    if (a.extra.length) c.log(tr("vrstvy založené až potom zůstaly beze změny: {0}", a.extra.join(", ")));
  },
});
