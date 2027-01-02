/**
 * UI26-07: seskupení podobných tlačítek pásu karet. Zdrojové skupiny (cad-app.tsx, sketcher.tsx, draft/*) zůstávají úplné –
 * paleta Ctrl+K, mikronávody i testy vidí každou variantu. Teprve pás je před vykreslením sbalí podle tabulky `FAMILIES`:
 * jedno tlačítko ukazuje naposledy použitou (nebo právě aktivní) variantu a klik ji rovnou spustí, šipka / podržení / šipka
 * dolů na klávesnici rozbalí ostatní s ikonou a popisem.
 */
import { tr } from "@/cad/i18n";
import type { RGroup, RItem, RMenuEntry } from "@/components/cad/ribbon";
import { noteBug } from "../w28hlaseni/quiet";

export type Family = {
  id: string;
  label: () => string;
  /** členové v pořadí nabídky, od nejpoužívanějšího; první existující je výchozí (místo na liště určuje w28nacrt/usage-order.ts) */
  ids: string[];
  /** velké tlačítko (jinak podle prvního člena) */
  big?: boolean;
  /** nabídka přepínačů: klik vždy rozbalí, nic se nepamatuje */
  toggles?: { icon: string; hint: () => string };
};
export type Split = { key: string; label: string; entries: RMenuEntry[]; current: string };

const F = (id: string, label: () => string, ids: string[], o: Partial<Family> = {}): Family => ({ id, label, ids, ...o });

export const FAMILIES: Record<string, Family[]> = {
  create: [
    F("extrude", () => tr("Vysunout / Vyříznout"), ["extrude", "extrudeCut"]),
    F("revolve", () => tr("Rotovat / Rotací vyříznout"), ["revolve", "revolveCut"]),
    F("sweep", () => tr("Tažení a spojení profilů"), ["sweep", "loft", "adv.twist"], { big: true }),
    F("text", () => tr("Text"), ["text", "adv.textOnCyl"]),
    F("prim", () => tr("Základní tělesa"), ["box", "cylinder", "tube", "cone", "sphere", "prim.prism", "prim.pyramid", "prim.wedge", "prim.torus", "tube.bent", "adv.dome"], { big: true }),
    F("hole", () => tr("Díra a závit"), ["hole", "thread"]),
    F("round", () => tr("Zaoblení a sražení"), ["fillet", "chamfer", "filletSetback", "filletConic", "adv.chainFillet"]),
    F("shell", () => tr("Skořepina, úkos, žebro"), ["shell", "draft", "rib", "draftParting", "adv.partingDraft", "adv.lipGroove"], { big: true }),
    F("direct", () => tr("Přímé úpravy ploch"), ["pushPull", "offsetFace", "thicken", "deleteFace"]),
    F("pattern", () => tr("Pole a zrcadlení"), ["pattern", "mirror", "adv.mirrorFeatures", "copyBody"], { big: true }),
    F("move", () => tr("Přesun a měřítko"), ["transform", "adv.scaleAbout"]),
    F("bodies", () => tr("Dělení a slučování těles"), ["split", "splitBodies", "combine", "adv.combineTool"], { big: true }),
    F("datum", () => tr("Roviny, osy, body"), ["datum", "datumAxis", "datumPoint", "csys"]),
    F("parts", () => tr("Strojní součásti"), ["gear.wizard", "gear.pair", "spring"], { big: true }),
  ],
  surface: [
    F("make", () => tr("Nová plocha"), ["surf.extrude", "surf.revolve", "surf.planar", "surf.sweep", "surf.loft", "surf.helixSweep"]),
    F("edit", () => tr("Úpravy ploch"), ["surf.offset", "surf.extend", "surf.extendEdge", "surf.replaceFace", "surf.cv"]),
    F("trim", () => tr("Oříznout a rozdělit"), ["surf.trimPlane", "surf.trimSketch", "surf.split"], { big: true }),
    F("solid", () => tr("Z ploch těleso"), ["surf.sew", "surf.close", "surf.thicken"], { big: true }),
    F("curves", () => tr("Křivky"), ["surf.helix", "surf.section", "surf.project"], { big: true }),
    F("fill", () => tr("Výplň a přechod"), ["surf.fill", "surf.blend", "surf.patch"]),
  ],
  sheet: [
    F("base", () => tr("Základ plechu"), ["sheet.base", "sheet.params"], { big: true }),
    F("bend", () => tr("Ohyby"), ["sheet.flange", "sheet.hem", "sheet.bend"], { big: true }),
    F("cut", () => tr("Výřez a úleva"), ["sheet.cut", "sheet.relief"], { big: true }),
    F("form", () => tr("Tvarování plechu"), ["sheet.rib", "sheet.louvre", "sheet.dimple", "sheet.bead", "sheet.lance", "sheet.bridge", "sheet.collar", "sheet.cardguide", "sheet.crossbreak"], { big: true }),
    F("out", () => tr("Výstupy rozvinu"), ["sheet.dxf", "sheet.svg", "sheet.table"], { big: true }),
  ],
  weld: [
    F("profile", () => tr("Profily a rám"), ["weld.member", "weld.frame", "weld.plate"]),
    F("joint", () => tr("Spoje profilů"), ["weld.trim", "weld.endCap", "weld.gusset"], { big: true }),
    F("bead", () => tr("Druhy svarů"), ["weld.bead", "weld.groove", "weld.plug", "weld.spot"]),
    F("out", () => tr("Výstupy svařence"), ["weld.cutList", "weld.weldTable"]),
  ],
  asm: [
    F("norm", () => tr("Normálie do sestavy"), ["screw", "pillar", "bush", "pin", "ring"], { big: true }),
    F("derived", () => tr("Díly ze sestavy, svary, forma"), ["derive", "sameParts", "asmWeld", "mold"], { big: true }),
    F("mates", () => tr("Vazby sestavy"), ["m1", "m3", "m2", "mAdv", "mMech"], { big: true }),
    F("motion", () => tr("Pohyb a pružiny"), ["motion", "springBetween"]),
    F("out", () => tr("Kusovník a rozložení"), ["bom", "exp"], { big: true }),
  ],
  tools: [
    F("measure", () => tr("Měření"), ["measure", "inspect", "mass"]),
    F("calc", () => tr("Výpočty"), ["couple", "strength", "heat", "channel", "flow", "belt", "hydro", "pneu", "circuit", "system", "flight", "cockpit", "turbo", "tunnel", "airframe", "aero", "wingload"], { big: true }),
    F("check", () => tr("Kontroly modelu"), ["adv.check", "adv.wallThickness", "dfm", "print3d", "compare", "mbd", "techCond", "adv.simplify"], { big: true }),
    F("params", () => tr("Proměnné a stavy dílu"), ["vars", "cfg"], { big: true }),
  ],
  view: [
    F("std", () => tr("Základní pohledy"), ["iso", "front", "top", "right", "left", "back", "bottom"]),
    F("style", () => tr("Styl zobrazení"), ["shadedEdges", "shaded", "wireframe", "hiddenLine", "xray"], { big: true }),
    F("proj", () => tr("Promítání"), ["ortho", "persp"], { big: true }),
  ],
  data: [
    F("save", () => tr("Uložit"), ["save", "saveAs"]),
    F("program", () => tr("Program"), ["settings", "palette", "start"], { big: true }),
  ],
  sketch: [
    F("line", () => tr("Úsečka, lomená čára, osa"), ["line", "centerline", "polyline"]),
    F("rect", () => tr("Obdélník a mnohoúhelník"), ["rect", "rectCenter", "rect3", "polygon"]),
    F("circle", () => tr("Kružnice a elipsa"), ["circle", "circle2", "circle3", "ellipse"]),
    F("arc", () => tr("Oblouk"), ["arc", "arcCenter", "arcTangent"]),
    F("slot", () => tr("Drážka"), ["slot", "slotArc"], { big: true }),
    F("curve", () => tr("Spline a bod"), ["spline", "point"], { big: true }),
    F("conDir", () => tr("Vazby směru"), ["con-horizontal", "con-vertical", "con-perpendicular", "con-parallel", "con-collinear"]),
    F("conTouch", () => tr("Vazby dotyku"), ["con-coincident", "con-tangent", "con-concentric", "con-midpoint", "con-pointOnCurve"]),
    F("conSize", () => tr("Vazby velikosti a polohy"), ["con-equal", "con-symmetric", "con-fixed"]),
    F("trim", () => tr("Oříznout, prodloužit, rozdělit"), ["trim", "extend", "split"]),
    F("offset", () => tr("Odsadit a promítnout"), ["offset", "project"]),
    F("corner", () => tr("Zaoblit a srazit roh"), ["fillet", "chamfer"]),
    F("move", () => tr("Přesunout, kopírovat, otočit, měřítko"), ["move", "copy", "rotate", "scale"]),
    F("pattern", () => tr("Zrcadlit a pole"), ["mirror", "patternLinear", "patternCircular"]),
    F("change", () => tr("Změna druhu čar"), ["construction", "explode"]),
    F("io", () => tr("Import, export a podklad"), ["imp", "dxf", "underlay", "coords"]),
    F("snaps", () => tr("Uchopení"), ["snap-end", "snap-mid", "snap-center", "snap-quad", "snap-int", "snap-near", "snap-perp", "snap-tan", "snap-origin", "snap-infer", "snap-auto"], { big: true, toggles: { icon: "magnet", hint: () => tr("Zapne nebo vypne jednotlivá uchopení kurzoru, vodítka a automatické vazby.") } }),
  ],
  "draft:draw": [
    F("line", () => tr("Úsečka, křivka, přímka"), ["line", "pline", "xline", "ray"]),
    F("rect", () => tr("Obdélník a mnohoúhelník"), ["rect", "polygon"], { big: true }),
    F("circle", () => tr("Kružnice a elipsa"), ["circle", "ellipse"]),
    F("arc", () => tr("Oblouk"), ["arc"]),
    F("curve", () => tr("Spline a bod"), ["spline", "point"], { big: true }),
    F("ask", () => tr("Dotazy na výkres"), ["dist", "area", "id", "list"], { big: true }),
  ],
  "draft:modify": [
    F("sel", () => tr("Výběr"), ["all", "none"]),
    F("move", () => tr("Posun, kopie, otočení, měřítko"), ["move", "copy", "rotate", "scale", "stretch", "align"]),
    F("trim", () => tr("Oříznout, prodloužit, přerušit, spojit"), ["trim", "extend", "break", "join", "lengthen"], { big: true }),
    F("corner", () => tr("Zaoblit a zkosit"), ["fillet", "chamfer"], { big: true }),
    F("curve", () => tr("Úprava křivek"), ["explode", "pedit", "splinedit", "reverse"]),
    F("divide", () => tr("Rozdělit a rozměřit"), ["divide", "measure"]),
    F("array", () => tr("Zrcadlit a pole"), ["mirror", "arrayrect", "arraypolar", "arraypath"], { big: true }),
    F("order", () => tr("Vlastnosti a pořadí objektů"), ["matchprop", "draworder", "overkill"]),
  ],
  "draft:layers": [
    F("obj", () => tr("Hladina podle objektu"), ["mcur", "loff", "lfrz", "llck"], { big: true }),
    F("all", () => tr("Všechny hladiny"), ["lall", "lunl"], { big: true }),
  ],
  "draft:annotate": [
    F("text", () => tr("Text"), ["an-mtext", "text2", "an-textedit"], { big: true }),
    F("dim", () => tr("Kóty"), ["an-dim", "an-dimlinear", "an-dimdiameter", "an-dimradius", "an-dimangular", "an-dimaligned", "an-dimcontinue", "an-dimbaseline", "an-centermark", "an-dimordinate", "an-dimarc"]),
    F("leader", () => tr("Odkaz a obláček"), ["an-mleader", "an-revcloud"]),
    F("hatch", () => tr("Šrafy"), ["an-hatch", "an-hatchedit"]),
  ],
  "draft:blocks": [
    F("block", () => tr("Vytvořit a uložit blok"), ["lo-block", "lo-wblock"]),
    F("bedit", () => tr("Upravit blok"), ["lo-bedit", "lo-bclose"], { big: true }),
    F("att", () => tr("Atributy bloků"), ["lo-attdef", "lo-attedit", "lo-attext"]),
  ],
  "draft:layout": [],
  "draft:output": [],
};

/** Klíč varianty v paměti naposledy použitých (`<id>` nebo `<id>/<položka nabídky>`). */
type Flat = { key: string; it: RItem; /** popisek na liště, je-li jiný než v nabídce */ bar?: string };

export function collapseGroups(groups: RGroup[], ctx: string | undefined, last: Record<string, string>): RGroup[] {
  const fams = ctx ? (FAMILIES[ctx] ?? []) : [];
  if (!fams.length) return groups;
  const byId = new Map<string, { it: RItem; g: number; big: boolean }>();
  groups.forEach((g, gi) => g.items.forEach((it, i) => byId.set(it.id, { it, g: gi, big: i < (g.big ?? g.items.length) })));
  const at = new Map<string, { it: RItem; big: boolean }>(); // id prvního člena → tlačítko skupiny
  const gone = new Set<string>();
  const tip = ctx!.startsWith("draft:") ? "draft" : ctx!;
  for (const f of fams) {
    const mem = f.ids.filter((id) => byId.has(id));
    if (mem.length < 2 && !byId.get(mem[0])?.it.menu) continue;
    const entries: RMenuEntry[] = [];
    const flat: Flat[] = [];
    const add = (key: string, it: RItem, parent = "") => {
      const e = { ...it, vkey: key } as RItem;
      // položka vzorníku „ANSI31 – ANSI Iron, Brick…“: na liště krátce s názvem příkazu „Šrafa ANSI31“
      const code = parent ? /^([A-Z][A-Z0-9_-]+) – /.exec(it.label)?.[1] : undefined;
      flat.push({ key, it: e, bar: code && `${parent} ${code}` });
      entries.push(e);
    };
    for (const id of mem) {
      const { it } = byId.get(id)!;
      if (it.menu) {
        if (mem.length > 1) entries.push({ divider: true, label: it.label });
        for (const e of it.menu) {
          if ("divider" in e) entries.push(e);
          else add(`${id}/${e.id}`, { ...e, tone: e.tone ?? it.tone, disabled: it.disabled || e.disabled, why: it.disabled ? it.why : e.why, kbd: e.kbd, tipCtx: tip === "draft" ? tip : `menu:${id}`, tipParent: tip === "draft" ? id : undefined }, it.label);
        }
      } else add(id, { ...it, tipCtx: tip });
    }
    if (!flat.length) continue;
    const first = byId.get(mem[0])!;
    const big = f.big ?? first.big;
    mem.forEach((id) => gone.add(id));
    if (f.toggles) {
      at.set(mem[0], { big, it: { id: `var-${f.id}`, label: f.label(), icon: f.toggles.icon, tone: "view", hint: f.toggles.hint(), menu: entries, keepOpen: true } });
      continue;
    }
    const key = `${ctx}/${f.id}`;
    const cur = flat.find((x) => x.it.active) ?? flat.find((x) => x.key === last[key]) ?? flat[0];
    at.set(mem[0], { big, it: { ...cur.it, label: cur.bar ?? cur.it.label, split: { key, label: f.label(), entries, current: cur.key } } });
  }
  return groups
    .map((g) => {
      const bigs: RItem[] = [];
      const small: RItem[] = [];
      g.items.forEach((it, i) => {
        const fam = at.get(it.id);
        if (fam) (fam.big ? bigs : small).push(fam.it);
        else if (!gone.has(it.id)) (i < (g.big ?? g.items.length) ? bigs : small).push(it);
      });
      return { ...g, big: bigs.length, items: [...bigs, ...small] };
    })
    .filter((g) => g.items.length);
}

/** Počet tlačítek na liště (pro měřítko „≤ 50 % dnešního“). */
export const countButtons = (groups: RGroup[]) => groups.reduce((a, g) => a + g.items.length, 0);

// ───────── naposledy použitá varianta (localStorage) ─────────
const KEY = "mn-cad-variants-v1";
let mem: Record<string, string> | null = null;
const subs = new Set<() => void>();
export function lastVariants(): Record<string, string> {
  if (mem) return mem;
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    mem = o && typeof o === "object" ? (o as Record<string, string>) : {};
  } catch {
    mem = {};
  }
  return mem;
}
export function rememberVariant(family: string, variant: string) {
  if (lastVariants()[family] === variant) return;
  mem = { ...lastVariants(), [family]: variant };
  try {
    localStorage.setItem(KEY, JSON.stringify(mem));
  } catch (bug0) {
    noteBug(bug0, "variants.rememberVariant");
    /* soukromý režim – platí do zavření stránky */
  }
  subs.forEach((s) => s());
}
export function onVariants(fn: () => void): () => void {
  subs.add(fn);
  return () => void subs.delete(fn);
}
