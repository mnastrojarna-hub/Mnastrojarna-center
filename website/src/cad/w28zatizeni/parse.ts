/** LT28-13 – zápis `zatížení …` (en `airload`, de `lastannahme`) nad otevřenou sestavou draku. */
import { fold } from "../agent-asm";
import { tr } from "../i18n";
import type { SurfaceKind } from "../w28pevnost/fatigue";
import { loadDefaults, type LoadSet } from "./wing";

const HEAD = ["zatizeni", "airload", "airloads", "lastannahme", "lastannahmen"];
export const LOAD_COMMANDS = [
  { cmd: 'zatížení [předpis 25] [VC 160 m/s] [VD 200 m/s] [výška 0 m] [materiál "EN AW-7075-T6"] [přistání 165 t] [lety 40000] [tabulka] [obrázek] [díl [30 %] [celý]]', en: 'airload [rule 25] [VC 160 m/s] [VD 200 m/s] [altitude 0 m] [material "EN AW-7075-T6"] [landing 165 t] [flights 40000] [table] [picture] [part [30 %] [whole]]', de: 'lastannahme [vorschrift 25] [VC 160 m/s] [VD 200 m/s] [höhe 0 m] [werkstoff "EN AW-7075-T6"] [landung 165 t] [flüge 40000] [tabelle] [bild] [teil [30 %] [ganz]]', desc: tr("Zatížení křídla otevřeného draku: obálka násobků a poryvů podle předpisu, posouvající síla, ohyb a krut po rozpětí, přistání, napětí ve skříni, průhyb a únava po letech; z nosníku vyrobí díl pro výpočet pevnosti.") },
];
const WORDS: Record<string, string[]> = {
  rule: ["predpis", "rule", "vorschrift"], h: ["vyska", "altitude", "hohe"], VC: ["vc"], VD: ["vd"], cl: ["clmax"], n: ["nasobek", "factor", "lastvielfaches"], mat: ["material", "werkstoff"],
  land: ["pristani", "landing", "landung"], sink: ["klesani", "sink", "sinken"], stroke: ["zdvih", "stroke", "hub"], eta: ["ucinnost", "efficiency", "wirkungsgrad"], notch: ["vrub", "notch", "kerbe"],
  flights: ["lety", "letu", "flights", "fluge"], surface: ["povrch", "surface", "oberflache"], table: ["tabulka", "table", "tabelle"], pic: ["obrazek", "picture", "bild"], part: ["dil", "part", "teil"], whole: ["cely", "whole", "ganz"],
};
const SURF: Record<SurfaceKind, string[]> = { polished: ["lesteny", "polished", "poliert"], ground: ["brouseny", "ground", "geschliffen"], machined: ["obrabeny", "machined", "bearbeitet"], rolled: ["valcovany", "rolled", "gewalzt"], forged: ["kovany", "forged", "geschmiedet"] };
/** `part` = vyrobit díl nosníku; číslo = místo v % délky od trupu, jinak nejvíc namáhané */
export type LoadCmd = { set: LoadSet; table: boolean; picture: boolean; part?: number | "worst"; /** celá výška nosníku místo pásnice */ whole?: boolean };

const SPEED = { "m/s": 1, "km/h": 1 / 3.6 };
/** null = jiný příkaz */
export function parseLoadLine(line: string): LoadCmd | null {
  const m = line.trim().match(/^([^\s;=]+)([\s\S]*)$/);
  if (!m || !HEAD.includes(fold(m[1]))) return null;
  const t = [...m[2].matchAll(/"([^"]*)"|„([^“]*)“|([^\s"]+)/g)].map((x) => x[3] ?? x[1] ?? x[2]);
  const set = loadDefaults();
  const cmd: LoadCmd = { set, table: false, picture: false };
  let i = 0;
  const num = (what: string, a: number, b: number, units: Record<string, number> = {}): number => {
    const q = t[i++]?.replace("−", "-").match(/^([+-]?\d+(?:[.,]\d+)?)(.*)$/);
    if (!q) throw new Error(tr("zatížení: za slovem „{0}“ čekám číslo", what));
    let u = q[2];
    if (!u && t[i] && t[i] in units) u = t[i++];
    if (u && !(u in units)) throw new Error(tr("zatížení: jednotka „{0}“ sem nepatří", u));
    const v = Number(q[1].replace(",", ".")) * (u ? units[u] : 1);
    if (!(v >= a && v <= b)) throw new Error(tr("zatížení: {0} {1} je mimo rozsah {2} až {3}", what, q[1], a, b));
    return v;
  };
  while (i < t.length) {
    const word = t[i++];
    const g = word.match(/^(E|Re|Rm|nu)=([\d.,]+)$/i);
    if (g) {
      const k = ({ e: "E", re: "re", rm: "rm", nu: "nu" } as const)[g[1].toLowerCase() as "e"];
      const v = Number(g[2].replace(",", "."));
      if (!(v > 0)) throw new Error(tr("zatížení: neplatná hodnota „{0}“", word));
      // modul v GPa jako u příkazu pevnost
      set.given[k] = k === "E" && v < 1000 ? v * 1000 : v;
      continue;
    }
    const k = Object.entries(WORDS).find(([, w]) => w.includes(fold(word)))?.[0];
    if (k === "rule") {
      const r = /^(?:CS-?|FAR-?|PART-?)?(23|25)$/i.exec(t[i++] ?? "")?.[1];
      if (!r) throw new Error(tr("zatížení: předpis je 25 (velká letadla) nebo 23 (malá letadla)"));
      set.rule = r as "23" | "25";
    } else if (k === "h") set.h = num(word, 0, 15_000, { m: 1, km: 1000 });
    else if (k === "VC" || k === "VD") set[k] = num(word, 5, 400, SPEED);
    else if (k === "cl") set.clMax = num(word, 0.5, 3.5);
    else if (k === "n") [set.nPos, set.nNeg] = [num(word, 1, 12), num(word, -8, 0)];
    else if (k === "mat") {
      if (!t[i]) throw new Error(tr("zatížení: za slovem „{0}“ čekám označení materiálu", word));
      set.material = t[i++];
    } else if (k === "land") set.landing = num(word, 1, 1e6, { kg: 1, t: 1000 });
    else if (k === "sink") set.sink = num(word, 0.3, 8, { "m/s": 1 });
    else if (k === "stroke") set.stroke = num(word, 20, 2000, { mm: 1, m: 1000 });
    else if (k === "eta") set.eta = num(word, 0.3, 1);
    else if (k === "notch") set.notch = num(word, 1, 10);
    else if (k === "flights") set.flights = num(word, 1, 1e7);
    else if (k === "surface") {
      const s = (Object.keys(SURF) as SurfaceKind[]).find((x) => SURF[x].includes(fold(t[i] ?? "")));
      if (!s) throw new Error(tr("zatížení: povrch je leštěný, broušený, obráběný, válcovaný nebo kovaný"));
      set.surface = s;
      i++;
    } else if (k === "table") cmd.table = true;
    else if (k === "pic") cmd.picture = true;
    else if (k === "part") cmd.part = /^\d/.test(t[i] ?? "") ? num(word, 0, 95, { "%": 1 }) : "worst";
    else if (k === "whole") cmd.whole = true, cmd.part ??= "worst";
    else throw new Error(tr("zatížení: slovu „{0}“ nerozumím; použij předpis, VC, VD, výška, CLmax, násobek, materiál, přistání, klesání, zdvih, lety, vrub, tabulka, obrázek, díl, celý", word));
  }
  return cmd;
}
