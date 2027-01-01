/**
 * NM28-08 – textové příkazy materiálové knihovny a převodů:
 *   převod tvrdost 45 HRC [na HV] [materiál 42CrMo4]   převod drsnost Ra 1,6 | Rz 10 | N7 | ∇∇ | třída 7 | 63 µin | broušení
 *   převod pórovitost 20 % hustota 8,8
 *   materiál hledat "11 523" [skupina nerez] [Rm 600] [teplota 100] [hustota max 1,5]
 *   materiál převod 11 523 na JIS   materiál údaje 42CrMo4 [tloušťka 50]   materiál porovnat POM-C; POM-H   materiál použít C45 [na EN]
 * `materiál <označení>` bez těchto slov zůstává zápisem do razítka (agent.ts).
 */
import { tr } from "../i18n";
import { fold } from "../w28potrubi/units";
import type { HardnessScale } from "./hardness";
import { stdOf, type Filter, type PropKey, type Std } from "./library";
import { PROCESSES } from "./roughness";
import type { RoughIn } from "./text";

export type MaterialCmd =
  | { k: "hardness"; scale: HardnessScale | "ShoreA" | "ShoreD"; v: number; to?: HardnessScale; mat?: string }
  | { k: "roughness"; in: RoughIn }
  | { k: "sinter"; poro: number; solid: number }
  | { k: "find"; text: string; group?: string; f: Filter[] }
  | { k: "convert"; text: string; std?: Std }
  | { k: "data"; text: string; t?: number }
  | { k: "compare"; items: string[] }
  | { k: "use"; text: string; std?: Std };

const num = (s: string): number => Number(s.replace(",", "."));
const NUM = "(\\d+(?:[.,]\\d+)?)";
const set = (s: string) => new Set(s.split(" "));
const CONVERT = set("prevod prevodnik convert conversion umrechnung umrechnen");
const MATERIAL = set("material werkstoff");
const SUB: [string, Set<string>][] = [
  ["hardness", set("tvrdost tvrdosti hardness harte haerte pevnost strength festigkeit")],
  ["roughness", set("drsnost drsnosti roughness rauheit")],
  ["sinter", set("porovitost porosity porositat porositaet")],
];
const ACT: [MaterialCmd["k"], Set<string>][] = [
  ["find", set("hledat najit hledej find search suchen")],
  ["convert", set("prevod prevest convert umrechnen")],
  ["data", set("udaje vlastnosti data properties daten eigenschaften")],
  ["compare", set("porovnat srovnat compare vergleichen")],
  ["use", set("pouzit vlozit use insert verwenden einsetzen")],
];
const TO = "(?:na|do|to|into|nach|in)";

function scaleOf(s: string): HardnessScale | "ShoreA" | "ShoreD" | undefined {
  const f = fold(s).replace(/[\s()]/g, "");
  if (/^hrc$/.test(f)) return "HRC";
  if (/^hrb(w)?$/.test(f)) return "HRB";
  if (/^hra$/.test(f)) return "HRA";
  if (/^hv(\d+)?$|^vickers$/.test(f)) return "HV";
  if (/^h?bw?(\d.*)?$|^hb.*$|^brinell$/.test(f)) return "HB";
  if (/^(mpa|n\/?mm2|rm|rmmpa)$/.test(f)) return "Rm";
  if (/^sho?re?a$|^sha$/.test(f)) return "ShoreA";
  if (/^sho?re?d$|^shd$/.test(f)) return "ShoreD";
}
const PROCESS_WORDS: Record<string, string> = {
  frezovani: "mill", milling: "mill", frasen: "mill", soustruzeni: "turn", turning: "turn", drehen: "turn", brouseni: "grind", grinding: "grind", schleifen: "grind", vrtani: "bore", vyvrtavani: "bore", boring: "bore", ausdrehen: "bore",
  lesteni: "polish", polishing: "polish", polieren: "polish", honovani: "hone", honing: "hone", honen: "hone", lapovani: "lap", lapping: "lap", lappen: "lap", superfinisovani: "superfinish", superfinishing: "superfinish", superfinish: "superfinish",
  vystruzovani: "ream", reaming: "ream", reiben: "ream", protahovani: "broach", broaching: "broach", raumen: "broach", hoblovani: "plane", planing: "plane", hobeln: "plane", laser: "laser", hloubeni: "edm", jiskreni: "edm", elektroerozivni: "edm", edm: "edm", erodieren: "edm",
  kovani: "forge", forging: "forge", schmieden: "forge", pila: "saw", sawing: "saw", sagen: "saw", valeckovani: "burnish", burnishing: "burnish", omilani: "tumble", tumbling: "tumble", protlacovani: "extrude", extruding: "extrude", plamen: "flame", plamenem: "flame", pisek: "sandcast", pisku: "sandcast",
};
const bad = (t: string): never => { throw new Error(t); };

function roughness(rest: string): RoughIn {
  const s = rest.trim();
  const tri = /^([∇▽]+)$/.exec(s.replace(/\s/g, ""));
  if (tri) return { k: "tri", n: tri[1].length };
  const f = fold(s).replace(/µ|μ/g, "u");
  let m = new RegExp(`^(ra|rz|rq|rms)\\s*=?\\s*${NUM}\\s*(um|uin|mikronu?|microns?)?$`).exec(f);
  if (m) return { k: m[1] === "ra" ? "Ra" : m[1] === "rz" ? "Rz" : "Rq", v: num(m[2]) * (m[3] === "uin" ? 0.0254 : 1) };
  m = new RegExp(`^${NUM}\\s*(uin|um)$`).exec(f);
  if (m) return { k: "Ra", v: num(m[1]) * (m[2] === "uin" ? 0.0254 : 1) };
  m = /^n\s*(\d{1,2})$/.exec(f);
  if (m) return { k: "N", n: Number(m[1]) };
  m = /^(?:znacka|trojuhelnik\w*|triangles?|dreieck\w*)\s*(\d)$/.exec(f);
  if (m) return { k: "tri", n: Number(m[1]) };
  m = /^(?:trida|class|klasse|gost)\s*(?:gost\s*)?(\d{1,2})(?:\s*gost)?$/.exec(f);
  if (m) return { k: "gost", n: Number(m[1]) };
  const p = f.split(/\s+/).map((w) => PROCESS_WORDS[w]).find(Boolean) ?? PROCESSES.find((x) => x.id === f)?.id;
  if (p) return { k: "process", id: p };
  return bad(tr("nerozumím „{0}“ – napište Ra 1.6, Rz 10, N7, 63 uin, RMS 1.8, ∇∇, třída 7 (GOST) nebo způsob obrábění (broušení)", s));
}

/** slova filtru → vlastnost; u teploty použití „aspoň“, u hustoty a nasákavosti „nejvýš“, pokud není řečeno jinak */
const FILTER: [RegExp, PropKey, "min" | "max"][] = [
  [/^(re|rp0[.,]?2|kluz|yield|streckgrenze)$/, "re", "min"],
  [/^(rm|pevnost|strength|festigkeit)$/, "rm", "min"],
  [/^(taznost|elongation|dehnung)$/, "a", "min"],
  [/^(modul|modulus|e-modul)$/, "E", "min"],
  [/^(teplota|temperature|temperatur)$/, "tmax", "min"],
  [/^(hustota|density|dichte)$/, "rho", "max"],
  [/^(nasakavost|absorption|wasseraufnahme)$/, "water", "max"],
  [/^(treni|friction|reibung)$/, "mu", "max"],
  [/^(porovitost|porosity|porositat)$/, "poro", "min"],
];
function search(rest: string): MaterialCmd {
  const w = rest.match(/"[^"]*"|„[^“”"]*[“”"]|\S+/g) ?? [];
  const text: string[] = [];
  const f: Filter[] = [];
  let group: string | undefined;
  for (let i = 0; i < w.length; i++) {
    const t = fold(w[i]);
    if (/^(skupina|group|gruppe)$/.test(t) && w[i + 1]) { group = w[++i].replace(/["„“”]/g, ""); continue; }
    const c = FILTER.find(([re]) => re.test(t));
    if (c) {
      const lim = fold(w[i + 1] ?? "");
      const word = /^(max|do|nejvys|bis|under|>=?|<=?)$/.test(lim) ? (/^>/.test(lim) ? "min" : "max") : /^(min|od|aspon|ab|over)$/.test(lim) ? "min" : undefined;
      const at = i + (word ? 2 : 1);
      if (new RegExp(`^-?${NUM}$`).test(w[at] ?? "")) {
        f.push({ k: c[1], [word ?? c[2]]: num(w[at]) });
        i = at;
        if (/^(mpa|g\/cm3|g\/cm³|%|°c|c)$/i.test(w[i + 1] ?? "")) i++;
        continue;
      }
    }
    text.push(w[i].replace(/["„“”]/g, ""));
  }
  if (!text.length && !f.length && !group) bad(tr("chybí, co hledat – třeba materiál hledat 11 523, nebo materiál hledat skupina nerez Rm 500"));
  return { k: "find", text: text.join(" "), ...(group ? { group } : {}), f };
}
/** „… na JIS“ na konci */
function target(rest: string): { text: string; std?: Std } {
  const m = new RegExp(`^(.*\\S)\\s+${TO}\\s+(\\S.*)$`, "i").exec(rest.trim());
  const std = m ? stdOf(m[2]) : undefined;
  if (m && !std && m[2].trim().split(/\s+/).length === 1) bad(tr("normu „{0}“ neznám – W.Nr., EN, DIN, ČSN, JIS, AISI, UNS, GOST, BS, AFNOR", m[2]));
  return std ? { text: clean(m![1]), std } : { text: clean(rest) };
}
const clean = (s: string) => s.trim().replace(/^["„“]|["“”]$/g, "").trim();

/** příkaz knihovny, nebo null, když řádek patří jinému příkazu (`materiál nerez` = materiál dílu) */
export function parseMaterialLine(line: string): MaterialCmd | null {
  const m = /^\s*(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/.exec(line);
  if (!m) return CONVERT.has(fold(line.trim())) ? bad(tr("napište hodnotu a stupnici – třeba převod tvrdost 45 HRC (HV, HB, HRC, HRB, HRA, MPa)")) : null;
  const [a, b, rest] = [fold(m[1]), fold(m[2]), (m[3] ?? "").trim()];
  if (CONVERT.has(a)) {
    const k = SUB.find(([, s]) => s.has(b))?.[0];
    if (k === "roughness") return rest ? { k, in: roughness(rest) } : bad(tr("chybí hodnota – třeba převod drsnost Ra 1.6"));
    if (k === "sinter") {
      const q = new RegExp(`^${NUM}\\s*%?\\s+(?:hustota|density|dichte)?\\s*${NUM}`).exec(fold(rest));
      return q ? { k, poro: num(q[1]), solid: num(q[2]) } : bad(tr("napište pórovitost a hustotu plného materiálu – třeba převod pórovitost 20 % hustota 8.8"));
    }
    if (k === "hardness") {
      const q = new RegExp(`^${NUM}\\s*([a-zA-Z][\\w/²]*(?:\\s+[ADad](?=\\s|$))?)(?:\\s+${TO}\\s+([a-zA-Z/²0-9]+))?(?:\\s+(?:materi[aá]l|werkstoff)?\\s*(.+))?$`, "i").exec(rest.replace("²", "2"));
      const scale = q ? scaleOf(q[2]) ?? scaleOf(q[2].split(/\s+/)[0]) : undefined;
      if (!q || !scale) return bad(tr("napište hodnotu a stupnici – třeba převod tvrdost 45 HRC (HV, HB, HRC, HRB, HRA, MPa)"));
      const to = q[3] ? scaleOf(q[3]) : undefined;
      if (q[3] && !to) bad(tr("stupnici „{0}“ neznám – HV, HB, HRC, HRB, HRA, MPa", q[3]));
      return { k, scale, v: num(q[1]), ...(to && !to.startsWith("Shore") ? { to: to as HardnessScale } : {}), ...(q[4] ? { mat: clean(q[4]) } : {}) };
    }
    // převod 11 523 na JIS
    const t = target(`${m[2]} ${rest}`);
    return t.std ? { k: "convert", ...t } : null;
  }
  if (!MATERIAL.has(a)) return null;
  const k = ACT.find(([, s]) => s.has(b))?.[0];
  if (!k) return null;
  if (k === "find") return search(rest);
  if (!rest) bad(tr("chybí označení materiálu – třeba materiál {0} 11 523", m[2]));
  if (k === "compare") {
    const items = rest.split(/\s*;\s*/).map(clean).filter(Boolean);
    return items.length >= 2 && items.length <= 6 ? { k, items } : bad(tr("porovnání potřebuje dva až šest materiálů oddělených středníkem – materiál porovnat POM-C; POM-H"));
  }
  if (k === "data") {
    const q = new RegExp(`^(.*\\S)\\s+(?:tlou[sš][tť]ka|pr[uů]m[eě]r|thickness|dicke|st[aä]rke)\\s+${NUM}(?:\\s*mm)?$`, "i").exec(rest);
    return q ? { k, text: clean(q[1]), t: num(q[2]) } : { k, text: clean(rest) };
  }
  return { k, ...target(rest) } as MaterialCmd;
}

/** příkaz z okna zpět na řádek (protokol, opakování) */
export const q = (s: string): string => (/[;"]|\s/.test(s) ? `"${s.replace(/"/g, "")}"` : s);

export const MATERIAL_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "převod tvrdost 45 HRC [na HV] [materiál 42CrMo4]",
    en: "convert hardness 45 HRC [to HV] [material 42CrMo4]",
    de: "umrechnung härte 45 HRC [nach HV] [werkstoff 42CrMo4]",
    desc: tr("převod tvrdosti HV, HB, HRC, HRB, HRA a pevnosti v MPa podle EN ISO 18265 pro nelegované a nízkolegované oceli; pro jiný materiál, Shore a mimo tabulku převod odmítne"),
  },
  {
    cmd: "převod drsnost Ra 1.6 | Rz 10 | N7 | RMS 1.8 | 63 uin | ∇∇ | třída 7 | broušení",
    en: "convert roughness Ra 1.6 | Rz 10 | N7 | RMS 1.8 | 63 uin | ∇∇ | class 7 | grinding",
    de: "umrechnung rauheit Ra 1.6 | Rz 10 | N7 | RMS 1.8 | 63 uin | ∇∇ | klasse 7 | schleifen",
    desc: tr("převod drsnosti Ra, N1–N12, µin, RMS a starých značek; Rz jen jako rozsah; řekne, čím se drsnosti dosáhne"),
  },
  {
    cmd: "převod pórovitost 20 % hustota 8.8",
    en: "convert porosity 20 % density 8.8",
    de: "umrechnung porosität 20 % dichte 8.8",
    desc: tr("hustota spékaného dílu nasucho a napuštěného olejem z pórovitosti a hustoty plného materiálu"),
  },
  {
    cmd: "materiál hledat 11 523 | skupina nerez [Re 300] [Rm 600] [teplota 100] [hustota max 1.5]",
    en: "material find 11 523 | group stainless [Re 300] [Rm 600] [temperature 100] [density max 1.5]",
    de: "werkstoff suchen 11 523 | gruppe edelstahl [Re 300] [Rm 600] [temperatur 100] [dichte max 1.5]",
    desc: tr("najde materiál podle kteréhokoli označení (W.Nr., EN, DIN, ČSN, JIS, AISI, UNS, GOST, BS, AFNOR, název plastu) nebo podle vlastností"),
  },
  {
    cmd: "materiál převod 11 523 na JIS",
    en: "material convert 11 523 to JIS",
    de: "werkstoff umrechnen 11 523 nach JIS",
    desc: tr("nejbližší odpovídající značka v jiné normě, čím se liší a z jakých zdrojů; nikdy ne „totožná“"),
  },
  {
    cmd: "materiál údaje 42CrMo4 [tloušťka 50] / materiál porovnat POM-C; POM-H",
    en: "material data 42CrMo4 [thickness 50] / material compare POM-C; POM-H",
    de: "werkstoff daten 42CrMo4 [dicke 50] / werkstoff vergleichen POM-C; POM-H",
    desc: tr("vlastnosti podle stavu a tloušťky, tepelné zpracování, svařitelnost, složení a zdroje; porovnání dvou až šesti materiálů"),
  },
  {
    cmd: "materiál použít 42CrMo4 [na EN]",
    en: "material use 42CrMo4 [to EN]",
    de: "werkstoff verwenden 42CrMo4 [nach EN]",
    desc: tr("zapíše materiál z knihovny do dílu, razítka a kusovníku; když program hustotu značky nezná, vezme ji z knihovny"),
  },
];
