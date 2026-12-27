/** Výběr a počítání stejných prvků, skupiny, izolace vrstvy (DD27-11). */
import { tr } from "../../i18n";
import { registerCommand, type Choice, type CmdCtx, type CmdGen } from "../commands";
import { nothing, pickObjects, unlocked } from "../edit/shared";
import { kindOf, type KindCtx } from "../kinds";
import { createLayer, deleteLayer, findLayer, isVisible, layerUse } from "../layers";
import { mapAllEntities, type DraftEntity } from "../model";
import { setSelection } from "../session";
import { evalNumber } from "../units";
import { shopNumber } from "./measure";

declare module "../model" {
  interface DraftBase {
    /** skupina: prvky se stejným číslem se vybírají najednou (v DXF / DWG se nepřenáší) */
    grp?: string;
  }
  interface DraftVars {
    /** vrstvy zhasnuté příkazem „nechat jen vrstvu“ – „všechny vrstvy zpět“ je rozsvítí */
    layiso?: string[];
  }
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
/** délka čáry, křivky nebo obvod */
const lengthOf = (e: DraftEntity, ctx: KindCtx) => kindOf(e)?.measure?.(e, ctx)?.length ?? null;

/** stejný druh, vrstva a hlavní rozměr: díra se stejným průměrem, vložení stejného bloku, text stejné výšky, kóta stejného druhu */
export function similar(a: DraftEntity, b: DraftEntity, kindOnly = false): boolean {
  if (a.type !== b.type || a.layer !== b.layer) return false;
  if (kindOnly) return true;
  if ((a.color ?? "ByLayer") !== (b.color ?? "ByLayer")) return false;
  if ((a.type === "circle" || a.type === "arc") && (b.type === "circle" || b.type === "arc")) return near(a.r, b.r);
  if (a.type === "insert" && b.type === "insert") return a.block === b.block;
  if ((a.type === "text" || a.type === "mtext") && (b.type === "text" || b.type === "mtext")) return near(a.h, b.h);
  if (a.type === "dimension" && b.type === "dimension") return a.kind === b.kind;
  if (a.type === "hatch" && b.type === "hatch") return a.pattern === b.pattern;
  return true;
}

const visible = (c: CmdCtx) => c.tx.entities.filter((e) => isVisible(c.tx.model, e));
const done = (c: CmdCtx, ids: string[], what: string) => {
  setSelection(c.session, ids);
  c.out("selection", ids);
  c.log(tr("✓ {0}: vybráno {1}", what, ids.length));
};

registerCommand({
  id: "SELECTSIMILAR",
  names: { cs: ["vybrat-podobné", "podobné"], en: ["selectsimilar"], de: ["ähnliche-wählen", "aehnliche-waehlen"] },
  group: "util",
  readonly: true,
  desc: () => tr("vybere všechny podobné prvky: díry stejného průměru, stejné bloky, texty stejné výšky, čáry na stejné vrstvě; „jen-druh“ na rozměr nehledí"),
  usage: () => tr("vybrat-podobné e4 | vybrat-podobné e4 jen-druh"),
  run: function* (c): CmdGen {
    const ids = yield* pickObjects(c, tr("Klikněte na vzor, například na jednu díru"));
    if (!ids.length) return nothing(c);
    let kindOnly = false;
    if (c.moreInput?.()) {
      const k = yield { k: "kw", none: true, msg: tr("Podle čeho"), kw: [{ id: "kind", cs: "jen-druh", en: "kind-only", de: "nur-art" }] };
      kindOnly = k.k === "kw";
    }
    const src = ids.map((id) => c.tx.get(id)!);
    done(c, visible(c).filter((e) => src.some((s) => similar(s, e, kindOnly))).map((e) => e.id), tr("podobné"));
  },
});

registerCommand({
  id: "SELECTINVERT",
  names: { cs: ["obrátit-výběr"], en: ["selectinvert", "invert-selection"], de: ["auswahl-umkehren"] },
  group: "util",
  readonly: true,
  desc: () => tr("vybere vše, co teď vybrané není"),
  usage: () => tr("obrátit-výběr"),
  line: (c) => {
    const s = new Set(c.session.sel);
    done(c, visible(c).filter((e) => !s.has(e.id)).map((e) => e.id), tr("obrácený výběr"));
  },
});

const BY = ["průměr", "poloměr", "délka", "text", "vrstva", "blok"] as const;
const BYW: Record<string, (typeof BY)[number]> = {
  prumer: "průměr", diameter: "průměr", durchmesser: "průměr", polomer: "poloměr", radius: "poloměr", delka: "délka", length: "délka", lange: "délka", laenge: "délka",
  text: "text", vrstva: "vrstva", hladina: "vrstva", layer: "vrstva", ebene: "vrstva", blok: "blok", block: "blok",
};
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

registerCommand({
  id: "SELECTBY",
  names: { cs: ["vybrat-podle"], en: ["selectby"], de: ["wählen-nach", "waehlen-nach"] },
  group: "util",
  readonly: true,
  desc: () => tr("vybere prvky podle míry nebo obsahu: průměr, poloměr, délka, text, vrstva, blok; hodnota i rozsah 8..10"),
  usage: () => tr("vybrat-podle průměr 9 | vybrat-podle délka 100..150 | vybrat-podle text \"M8\" | vybrat-podle vrstva OSY"),
  run: function* (c): CmdGen {
    const w = yield { k: "text", msg: tr("Podle čeho vybrat"), choices: BY.map((v): Choice => ({ v, label: tr(v) })) };
    const by = w.k === "text" ? BYW[fold(w.s.trim())] : undefined;
    if (!by) return c.reject(tr("neznámý údaj – použijte průměr, poloměr, délka, text, vrstva nebo blok"));
    const m = c.tx.model;
    const choices: Choice[] | undefined = by === "vrstva" ? m.layers.map((l) => ({ v: l.name })) : by === "blok" ? (m.blocks ?? []).filter((b) => !b.anonymous).map((b) => ({ v: b.name })) : by === "průměr" ? holeSizes(visible(c)).slice(0, 12).map(([d, n]) => ({ v: String(d), label: `Ø ${shopNumber(d)} (${n}×)` })) : undefined;
    const x = yield { k: "text", msg: by === "text" ? tr("Napište hledaný text") : by === "vrstva" || by === "blok" ? tr("Vyberte název") : tr("Napište míru, například 9 nebo rozsah 8..10"), ...(choices?.length ? { choices } : {}) };
    if (x.k !== "text") return;
    const s = x.s.trim();
    const ctx = c.kctx();
    let ok: (e: DraftEntity) => boolean;
    if (by === "text") ok = (e) => textFields(e).some((t) => fold(t).includes(fold(s)));
    else if (by === "vrstva") {
      const l = findLayer(m, s);
      if (!l) return c.reject(tr("vrstva „{0}“ ve výkresu není", s));
      ok = (e) => e.layer === l.name;
    } else if (by === "blok") ok = (e) => e.type === "insert" && fold(e.block) === fold(s);
    else {
      const [a, b] = s.split("..").map((t) => evalNumber(t.replace(",", ".")));
      if (!Number.isFinite(a) || (b !== undefined && !Number.isFinite(b))) return c.reject(tr("„{0}“ není číslo ani rozsah (8..10)", s));
      const fits = (v: number | null) => v !== null && (b === undefined ? Math.abs(v - a) <= Math.max(5e-4, 1e-6 * a) : v >= Math.min(a, b) - 1e-9 && v <= Math.max(a, b) + 1e-9);
      const k = by === "průměr" ? 2 : 1;
      ok = by === "délka" ? (e) => e.type !== "circle" && fits(lengthOf(e, ctx)) : (e) => (e.type === "circle" || (by === "poloměr" && e.type === "arc")) && fits((e as { r: number }).r * k);
    }
    done(c, visible(c).filter(ok).map((e) => e.id), `${tr(by)} ${s}`);
  },
});

/** průměry kružnic a jejich počty, od nejmenšího */
export function holeSizes(list: readonly DraftEntity[]): [number, number][] {
  const m = new Map<number, number>();
  for (const e of list) if (e.type === "circle") m.set(+(e.r * 2).toFixed(4), (m.get(+(e.r * 2).toFixed(4)) ?? 0) + 1);
  return [...m].sort((a, b) => a[0] - b[0]);
}

/** texty prvku, ve kterých se hledá */
export function textFields(e: DraftEntity): string[] {
  if (e.type === "text" || e.type === "mtext" || e.type === "tolerance") return [e.s];
  if (e.type === "dimension") return e.text ? [e.text] : [];
  if (e.type === "leader" || e.type === "surfsym") return e.text ? [e.text] : [];
  if (e.type === "insert") return (e.attribs ?? []).map((a) => a.value);
  return [];
}

registerCommand({
  id: "COUNT",
  names: { cs: ["spočítat"], en: ["count"], de: ["zählen", "zaehlen"] },
  group: "inquiry",
  readonly: true,
  desc: () => tr("spočítá díry podle průměru, vložené bloky podle názvu a ostatní prvky podle druhu; bez výběru celý výkres"),
  usage: () => tr("spočítat | spočítat e3 e5 e8 | spočítat hladina OBRYS"),
  run: function* (c): CmdGen {
    let ids = c.session.sel;
    if (c.moreInput?.()) {
      const s = yield { k: "select", msg: tr("Vyberte objekty") };
      ids = s.k === "sel" ? s.ids : [];
    }
    const all = !ids.length;
    const list = all ? visible(c) : ids.map((id) => c.tx.get(id)).filter((e): e is DraftEntity => !!e);
    const holes = holeSizes(list).map(([d, n]) => ({ label: `Ø ${shopNumber(d)}`, n }));
    const by = new Map<string, number>();
    for (const e of list) {
      if (e.type === "circle") continue;
      const k = e.type === "insert" ? tr("blok {0}", e.block) : (kindOf(e)?.label() ?? e.type);
      by.set(k, (by.get(k) ?? 0) + (e.type === "insert" ? Math.max(1, e.cols ?? 1) * Math.max(1, e.rows ?? 1) : 1));
    }
    const rows = [...holes, ...[...by].sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n }))];
    c.out("count", rows);
    c.log(all ? tr("✓ celý výkres, prvků {0}:", list.length) : tr("✓ ve výběru, prvků {0}:", list.length));
    for (const r of rows) c.log(`  ${r.n}× ${r.label}`);
    c.ui?.counted?.(all ? tr("Celý výkres") : tr("Výběr"), rows);
  },
});

// ---------------------------------------------------------------- skupiny

/** doplní do výběru zbytek skupin (klik na jeden prvek skupiny vybere celou) */
export function withGroups(list: readonly DraftEntity[], ids: string[]): string[] {
  const set = new Set(ids);
  const g = new Set<string>();
  for (const e of list) if (e.grp && set.has(e.id)) g.add(e.grp);
  if (!g.size) return ids;
  const out = [...ids];
  for (const e of list) if (e.grp && g.has(e.grp) && !set.has(e.id)) out.push(e.id);
  return out;
}

registerCommand({
  id: "GROUP",
  names: { cs: ["seskupit", "skupina"], en: ["group"], de: ["gruppieren", "gruppe"] },
  alias: ["G"],
  group: "modify",
  desc: () => tr("spojí vybrané prvky do skupiny, která se vybírá jedním klikem"),
  usage: () => tr("seskupit e3 e4 e5"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte prvky do skupiny")));
    if (ids.length < 2) return c.reject(tr("do skupiny patří aspoň dva prvky"));
    const g = c.tx.newId();
    for (const id of ids) c.tx.update(id, (e) => ({ ...e, grp: g }));
    setSelection(c.session, ids);
    c.log(tr("✓ skupina z {0} prvků", ids.length));
  },
});
registerCommand({
  id: "UNGROUP",
  names: { cs: ["zrušit-skupinu"], en: ["ungroup"], de: ["gruppe-auflösen", "gruppe-aufloesen"] },
  group: "modify",
  desc: () => tr("rozdělí skupinu zpátky na jednotlivé prvky"),
  usage: () => tr("zrušit-skupinu e3"),
  run: function* (c): CmdGen {
    const ids = withGroups(c.tx.entities, yield* pickObjects(c, tr("Klikněte na skupinu"), (e) => !!e.grp));
    if (!ids.length) return c.reject(tr("vybraný prvek ve skupině není"));
    for (const id of ids)
      c.tx.update(id, (e) => {
        const n = { ...e };
        delete n.grp;
        return n;
      });
    c.log(tr("✓ skupina zrušena, prvků {0}", ids.length));
  },
});

// ---------------------------------------------------------------- vrstvy

registerCommand({
  id: "LAYISO",
  names: { cs: ["nechat-vrstvu", "izolovat-hladinu"], en: ["layiso"], de: ["ebene-isolieren"] },
  group: "layer",
  desc: () => tr("nechá svítit jen vrstvy vybraných prvků a ostatní zhasne; „všechny vrstvy zpět“ je zase rozsvítí"),
  usage: () => tr("nechat-vrstvu e3 | vrstvy-zpět"),
  run: function* (c): CmdGen {
    const ids = yield* pickObjects(c, tr("Klikněte na prvek, jehož vrstva má zůstat"));
    if (!ids.length) return nothing(c);
    const keep = new Set(ids.map((id) => c.tx.get(id)!.layer));
    const off = c.tx.model.layers.filter((l) => l.on && !keep.has(l.name)).map((l) => l.name);
    c.tx.setModel((m) => ({ ...m, layers: m.layers.map((l) => (off.includes(l.name) ? { ...l, on: false } : l)), vars: { ...m.vars, layiso: [...(m.vars.layiso ?? []).filter((n) => !keep.has(n)), ...off], clayer: keep.has(m.vars.clayer) ? m.vars.clayer : [...keep][0] } }));
    setSelection(c.session, []);
    c.log(tr("✓ svítí jen: {0} (zhasnuto {1}) – zpět: vrstvy-zpět", [...keep].join(", "), off.length));
  },
});
registerCommand({
  id: "LAYUNISO",
  names: { cs: ["vrstvy-zpět"], en: ["layuniso"], de: ["ebenen-zurück", "ebenen-zurueck"] },
  group: "layer",
  desc: () => tr("rozsvítí vrstvy, které zhasl příkaz „nechat jen vrstvu“"),
  usage: () => tr("vrstvy-zpět"),
  line: (c) => {
    const l = c.tx.model.vars.layiso ?? [];
    if (!l.length) return c.log(tr("žádné vrstvy takhle zhasnuté nejsou"));
    c.tx.setModel((m) => {
      const vars = { ...m.vars };
      delete vars.layiso;
      return { ...m, vars, layers: m.layers.map((x) => (l.includes(x.name) ? { ...x, on: true } : x)) };
    });
    c.log(tr("✓ zase svítí vrstvy: {0}", l.join(", ")));
  },
});
registerCommand({
  id: "LAYMOVE",
  names: { cs: ["na-vrstvu", "přesunout-na-hladinu"], en: ["laymove", "to-layer"], de: ["auf-ebene"] },
  group: "layer",
  desc: () => tr("přesune vybrané prvky na jinou vrstvu; vrstvu, která ještě není, založí"),
  usage: () => tr("na-vrstvu e3 e5 OSY"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte prvky")));
    if (!ids.length) return nothing(c);
    const t = yield { k: "text", msg: tr("Na kterou vrstvu? (novou napište)"), choices: c.tx.model.layers.map((l): Choice => ({ v: l.name, ...(typeof l.color === "string" ? { swatch: l.color } : {}) })) };
    if (t.k !== "text" || !t.s.trim()) return;
    const name = t.s.trim();
    let l = findLayer(c.tx.model, name);
    if (!l) {
      c.tx.setModel((m) => createLayer(m, name));
      l = findLayer(c.tx.model, name)!;
      c.log(tr("založena nová vrstva „{0}“", l.name));
    }
    const to = l.name;
    for (const id of ids) c.tx.update(id, (e) => ({ ...e, layer: to }));
    c.log(tr("✓ na vrstvě „{0}“ prvků: {1}", to, ids.length));
  },
});

registerCommand({
  id: "LAYMERGE",
  names: { cs: ["sloučit-vrstvu", "sloučit-hladiny"], en: ["laymerge"], de: ["ebenen-zusammenführen", "ebenen-zusammenfuehren"] },
  group: "layer",
  desc: () => tr("přesune všechno z vrstvy vybraného prvku na jinou vrstvu (i v blocích a listech) a prázdnou vrstvu smaže"),
  usage: () => tr("sloučit-vrstvu e3 OBRYS"),
  run: function* (c): CmdGen {
    const ids = yield* pickObjects(c, tr("Klikněte na prvek, jehož vrstva má zaniknout"));
    if (!ids.length) return nothing(c);
    const from = new Set(ids.map((id) => c.tx.get(id)!.layer));
    const t = yield { k: "text", msg: tr("Do které vrstvy sloučit?"), choices: c.tx.model.layers.filter((l) => !from.has(l.name)).map((l): Choice => ({ v: l.name })) };
    if (t.k !== "text") return;
    const to = findLayer(c.tx.model, t.s.trim());
    if (!to) return c.reject(tr("vrstva „{0}“ ve výkresu není", t.s.trim()));
    from.delete(to.name);
    const lock = [...from].filter((n) => findLayer(c.tx.model, n)?.locked);
    if (lock.length) return c.reject(tr("vrstva je zamčená: {0}", lock.join(", ")));
    if (!from.size) return c.reject(tr("vyberte jinou cílovou vrstvu"));
    let n = 0;
    for (const l of from) {
      n += layerUse(c.tx.model, l);
      c.tx.setModel((m) => (l === "0" ? mapAllEntities(m, (e) => (e.layer === "0" ? { ...e, layer: to.name } : e)) : deleteLayer(m.vars.clayer === l ? { ...m, vars: { ...m.vars, clayer: to.name } } : m, l, { moveTo: to.name })));
    }
    c.log(tr("✓ {0} → „{1}“, prvků {2}", [...from].join(", "), to.name, n));
  },
});
registerCommand({
  id: "LAYDEL",
  names: { cs: ["smazat-vrstvu"], en: ["laydel"], de: ["ebene-löschen", "ebene-loeschen"] },
  group: "layer",
  desc: () => tr("smaže vrstvu vybraného prvku i se vším, co na ní je"),
  usage: () => tr("smazat-vrstvu e3"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Klikněte na prvek, jehož vrstva se má smazat")));
    if (!ids.length) return nothing(c);
    const from = new Set(ids.map((id) => c.tx.get(id)!.layer));
    const del = c.tx.entities.filter((e) => from.has(e.layer)).map((e) => e.id);
    for (const id of del) c.tx.remove(id);
    let used = false;
    c.tx.setModel((m) => {
      mapAllEntities(m, (e) => ((used ||= from.has(e.layer)), e));
      return used ? m : { ...m, layers: m.layers.filter((l) => l.name === "0" || !from.has(l.name)), vars: { ...m.vars, clayer: from.has(m.vars.clayer) ? "0" : m.vars.clayer } };
    });
    setSelection(c.session, []);
    c.log(tr("✓ smazáno prvků {0} z vrstvy {1}", del.length, [...from].join(", ")));
    if (used) c.log(tr("vrstva zůstala, používá ji ještě blok nebo list"));
  },
});
