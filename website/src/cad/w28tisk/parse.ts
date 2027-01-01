/** Vlna 28, 3T28-01 – příkaz `tisk …` (EN `print`, DE `drucken`). Každému slovu program rozumí, nebo to řekne. */
import { tr } from "../i18n";
import { fold, isNumber, take, type Quantity } from "../w28potrubi/units";
import { PLASTICS, SETUP, type Setup, type Tech } from "./tech";

export type Turn = { k: "best" } | { k: "model" } | { k: "axis"; axis: string } | { k: "face"; face: number } | { k: "turn"; a: [number, number, number] };
export type PrintCmd = {
  tech: Tech; part?: string; turn: Turn; copies: number | "max";
  set: Partial<Setup>; /** přídavek na průměr díry, o který se díry opravdu rozšíří */ grow: number;
  plastic?: string; out?: "3mf" | "stl"; chart: boolean;
};
export class PrintError extends Error {
  constructor(t: string, fix?: string) {
    super(`${tr("tisk")}: ${t}${fix ? ` – ${fix}` : ""}`);
  }
}
type Key = "bed" | "pose" | "best" | "model" | "face" | "down" | "turn" | "copies" | "max" | "gap" | "edge" | "layer" | "line" | "infill" | "walls" | "angle" | "bridge" | "grow" | "plastic" | "density" | "speed" | "pause" | "melt" | "wall" | "hole" | "part" | "out" | "chart" | "3d" | Tech;
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("3d", "3d");
add("fff", "struna", "strunou", "filament", "fff", "fdm");
add("resin", "pryskyřice", "pryskyřicí", "resin", "harz", "sla");
add("powder", "prášek", "práškem", "powder", "pulver", "sls");
add("bed", "podložka", "plate", "bed", "druckplatte", "platte");
add("pose", "orientace", "poloha", "orientation", "ausrichtung", "lage");
add("best", "nejlepší", "best", "beste");
add("model", "model", "modell");
add("face", "plocha", "face", "fläche");
add("down", "dolů", "down", "unten");
add("turn", "natočit", "rotate", "drehen");
add("copies", "kusů", "kusy", "kus", "copies", "stück");
add("max", "max", "maximum");
add("gap", "mezera", "gap", "abstand");
add("edge", "okraj", "margin", "rand");
add("layer", "vrstva", "layer", "schicht");
add("line", "čára", "line", "linie", "bahnbreite");
add("infill", "výplň", "infill", "füllung");
add("walls", "obvody", "obvodů", "perimeters", "konturen");
add("angle", "převis", "overhang", "überhang");
add("bridge", "most", "bridge", "brücke");
add("grow", "přídavek", "allowance", "aufmaß");
add("plastic", "materiál", "material", "werkstoff");
add("density", "hustota", "density", "dichte");
add("speed", "rychlost", "speed", "geschwindigkeit");
add("pause", "navrstvu", "perlayer", "proschicht");
add("melt", "tuhnutí", "buildrate", "aufbaurate");
add("wall", "stěna", "wall", "wand");
add("hole", "díra", "hole", "bohrung", "loch");
add("part", "díl", "part", "teil");
add("out", "export", "soubor", "file", "datei");
add("chart", "graf", "obrázek", "chart", "picture", "diagramm", "bild");

const HEAD = new Set(["tisk", "print", "drucken"]);
export const isPrint = (s: string | undefined): boolean => !!s && HEAD.has(fold(s).replace(/:$/, ""));
/** meze čísel; v jednotkách nastavení */
const NUMS: Partial<Record<Key, { q: Quantity; k: number; lo: number; hi: number; to: keyof Setup; name: () => string }>> = {
  gap: { q: "size", k: 1000, lo: 0, hi: 200, to: "gap", name: () => tr("mezera mezi kusy") },
  edge: { q: "size", k: 1000, lo: 0, hi: 200, to: "edge", name: () => tr("okraj podložky") },
  layer: { q: "size", k: 1000, lo: 0.01, hi: 2, to: "layer", name: () => tr("výška vrstvy") },
  line: { q: "size", k: 1000, lo: 0.1, hi: 5, to: "line", name: () => tr("šířka čáry") },
  infill: { q: "percent", k: 0.01, lo: 0, hi: 1, to: "infill", name: () => tr("výplň") },
  walls: { q: "none", k: 1, lo: 1, hi: 50, to: "walls", name: () => tr("počet obvodů") },
  angle: { q: "angle", k: 1, lo: 0, hi: 89, to: "angle", name: () => tr("převis bez podpory") },
  bridge: { q: "size", k: 1000, lo: 0, hi: 200, to: "bridge", name: () => tr("délka mostu") },
  density: { q: "density", k: 0.001, lo: 0.1, hi: 25, to: "density", name: () => tr("hustota") },
  speed: { q: "speed", k: 1000, lo: 1, hi: 2000, to: "speed", name: () => tr("rychlost tisku") },
  pause: { q: "time", k: 1, lo: 0, hi: 600, to: "pause", name: () => tr("čas navíc na vrstvu") },
  melt: { q: "none", k: 1, lo: 0.1, hi: 1000, to: "melt", name: () => tr("objem za sekundu") },
  wall: { q: "size", k: 1000, lo: 0.1, hi: 20, to: "wall", name: () => tr("nejtenčí stěna") },
  hole: { q: "size", k: 1000, lo: 0.1, hi: 50, to: "hole", name: () => tr("nejmenší díra") },
};
/** jednotka, která se u holého čísla předpokládá, není vždy první v tabulce */
const BARE: Partial<Record<Quantity, string>> = { density: "g/cm3", speed: "mm/s" };

type Tok = { w: string; q: boolean };
export function parsePrintLine(line: string): PrintCmd | null {
  const w: Tok[] = [...line.trim().replace(/;/g, " ").matchAll(/"([^"]*)"|„([^“”"]*)[“”"]|(\S+)/g)].map((m) => ({ w: m[1] ?? m[2] ?? m[3], q: m[3] === undefined }));
  if (!w.length || w[0].q || !isPrint(w[0].w)) return null;
  const c: PrintCmd = { tech: "fff", turn: { k: "best" }, copies: 1, set: {}, grow: 0, chart: false };
  const plain = w.map((x) => (x.q ? "" : x.w));
  let i = 1;
  const key = (at = i): Key | undefined => (plain[at] ? KEYS[fold(plain[at])] : undefined);
  const number = (q: Quantity, name: string, lo: number, hi: number, k: number): number => {
    const unit = BARE[q];
    const glued = unit && isNumber(plain[i]) && /^[+-]?[\d.,]+$/.test(plain[i]) && (!plain[i + 1] || take([`1${plain[i + 1]}`], 0, q)?.unit !== undefined || KEYS[fold(plain[i + 1])]) ? take([plain[i] + unit], 0, q) : null;
    const at = glued ?? take(plain, i, q);
    if (!at) throw new PrintError(tr("čekám číslo: {0}", name));
    if (at.unit) throw new PrintError(tr("neznámá jednotka „{0}“: {1}", at.unit, name));
    const v = Number((at.v * k).toPrecision(12));
    if (!(v >= lo && v <= hi)) throw new PrintError(tr("{0} je mimo dovolený rozsah", name), `${lo} – ${hi}`);
    i = glued ? i + 1 : at.next;
    return v;
  };
  while (i < w.length) {
    const k = w[i].q ? undefined : key();
    if (!k) throw new PrintError(tr("nerozumím „{0}“", w[i].w), tr("vzor je v seznamu příkazů u slova tisk"));
    i++;
    const n = NUMS[k];
    if (n) {
      const v = number(n.q, n.name(), n.lo, n.hi, n.k);
      if (k === "walls" && v % 1) throw new PrintError(tr("{0}: čekám celé číslo", n.name()));
      c.set[n.to] = v as never;
      continue;
    }
    switch (k) {
      case "3d": continue;
      case "fff": case "resin": case "powder": c.tech = k; continue;
      case "bed": {
        const m = /^([\d.,]+)[x×]([\d.,]+)[x×]([\d.,]+)(?:mm)?$/i.exec(plain[i] ?? "");
        const v = m ? [m[1], m[2], m[3]].map((s) => Number(s.replace(",", "."))) : [];
        if (v.length !== 3 || !v.every((x) => x >= 10 && x <= 5000)) throw new PrintError(tr("podložka se píše šířka x hloubka x výška v mm"), "220x220x250");
        c.set.bed = v as [number, number, number];
        i++;
        if (fold(plain[i] ?? "") === "mm") i++;
        continue;
      }
      case "pose": {
        const t = key();
        const ax = /^([+-])([xyz])$/i.exec(plain[i] ?? "");
        if (t === "best") c.turn = { k: "best" };
        else if (t === "model") c.turn = { k: "model" };
        else if (ax) c.turn = { k: "axis", axis: ax[1] + ax[2].toUpperCase() };
        else if (t === "face") {
          const f = /^f?(\d+)$/i.exec(plain[++i] ?? "");
          if (!f || !Number(f[1])) throw new PrintError(tr("za slovem plocha čekám číslo plochy"), "orientace plocha 3");
          c.turn = { k: "face", face: Number(f[1]) };
        } else if (t === "turn") {
          i++;
          const a = [0, 1, 2].map(() => number("angle", tr("úhel natočení"), -360, 360, 1));
          c.turn = { k: "turn", a: a as [number, number, number] };
          i--;
        } else throw new PrintError(tr("nerozumím „{0}“", plain[i] || tr("konec řádku")), tr("orientace nejlepší, model, −Z, plocha 3, nebo natočit 90 0 0"));
        i++;
        if (key() === "down") i++;
        continue;
      }
      case "copies":
        if (key() === "max") {
          c.copies = "max";
          i++;
        } else {
          c.copies = number("none", tr("počet kusů"), 1, 1000, 1);
          if (c.copies % 1) throw new PrintError(tr("{0}: čekám celé číslo", tr("počet kusů")));
        }
        continue;
      case "grow": c.grow = number("size", tr("přídavek na díry"), 0, 2, 1000); continue;
      case "plastic": {
        const p = fold(plain[i] ?? "");
        if (!Object.hasOwn(PLASTICS, p)) throw new PrintError(tr("materiál „{0}“ neznám", plain[i] ?? ""), tr("umím {0}; jiný zadejte hustotou: hustota 1,3 g/cm3", Object.keys(PLASTICS).join(", ")));
        c.plastic = p;
        c.set.density = PLASTICS[p];
        i++;
        continue;
      }
      case "part":
        if (!w[i]?.w) throw new PrintError(tr("za slovem díl čekám název v uvozovkách"));
        c.part = w[i++].w;
        continue;
      case "out": {
        const f = fold(plain[i] ?? "");
        if (f !== "3mf" && f !== "stl") throw new PrintError(tr("soubor pro tisk je 3mf nebo stl"));
        c.out = f;
        i++;
        continue;
      }
      case "chart": c.chart = true; continue;
      default: throw new PrintError(tr("nerozumím „{0}“", plain[i - 1]), tr("vzor je v seznamu příkazů u slova tisk"));
    }
  }
  if (c.plastic && c.tech !== "fff") throw new PrintError(tr("materiál podle názvu umím jen u struny"), tr("u pryskyřice a prášku zadejte hustotu"));
  return c;
}
export const setupOf = (c: PrintCmd): Setup => ({ ...SETUP[c.tech], ...c.set });

/** řádky příručky; každá jde sama spustit */
export const PRINT_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "tisk struna podložka 220x220x250 [materiál petg] [vrstva 0.2] [výplň 20 %] [převis 45] [most 10] [graf]",
    en: "print filament plate 220x220x250 [material petg] [layer 0.2] [infill 20 %] [overhang 45] [bridge 10] [chart]",
    de: "drucken filament druckplatte 220x220x250 [werkstoff petg] [schicht 0.2] [füllung 20 %] [überhang 45] [brücke 10] [diagramm]",
    desc: tr("příprava dílu na 3D tisk: navrhne polohu na podložce, řekne, zda se vejde, kde budou podpory, které stěny a díry jsou na tisk malé a kolik materiálu a času to asi vezme. Technologie je struna, pryskyřice nebo prášek"),
  },
  {
    cmd: "tisk pryskyřice podložka 140x80x160 orientace natočit 45 0 0 [vrstva 0.05] [díl \"A\"]",
    en: "print resin plate 140x80x160 orientation rotate 45 0 0 [layer 0.05] [part \"A\"]",
    de: "drucken harz druckplatte 140x80x160 ausrichtung drehen 45 0 0 [schicht 0.05] [teil \"A\"]",
    desc: tr("vlastní poloha: orientace nejlepší, model (jak je nakreslený), −Z (osa dolů), plocha 3 dolů, nebo natočit kolem X, Y, Z. V sestavě se vybere díl názvem"),
  },
  {
    cmd: "tisk struna kusů 6 mezera 5 přídavek 0.2 export 3mf",
    en: "print filament copies 6 gap 5 allowance 0.2 file 3mf",
    de: "drucken filament stück 6 abstand 5 aufmaß 0.2 datei 3mf",
    desc: tr("soubor pro tisk v navržené poloze a s více kusy na podložce (kusů max = kolik se vejde), formát 3mf nebo stl. Přídavek rozšíří kruhové díry o zadanou hodnotu na průměru; model se nemění"),
  },
];
