/**
 * Vlna 26, AU26-11 – příkaz `vyrobitelnost [díl "A"] [technologie] [mez=hodnota …]` a `vyrobitelnost meze [technologie]`
 * (EN `manufacturability`, DE `fertigbarkeit`). Mez zadaná v příkazu platí jen pro tento běh; trvale se mění v panelu.
 */
import { tr } from "../i18n";
import { DFM_LIMITS, LIMIT_KEYS, type DfmLimitKey, type DfmLimits, type DfmTech } from "./dfm-types";

export type DfmCmd = { op: "check" | "limits"; tech: DfmTech | "auto"; part?: string; limits: Partial<DfmLimits> };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const HEAD = new Set(["vyrobitelnost", "manufacturability", "fertigbarkeit", "dfm"]);
const TECH: Record<string, DfmTech | "auto"> = {};
const add = (t: DfmTech | "auto", ...w: string[]) => w.forEach((x) => (TECH[fold(x)] = t));
add("auto", "auto", "automaticky", "automatic", "automatisch");
add("machining", "obrábění", "obrobení", "frézování", "soustružení", "machining", "milling", "turning", "zerspanung", "fräsen", "drehen");
add("wire", "drát", "drátem", "drátořez", "wire", "edm", "draht", "drahterodieren");
add("laser", "laser", "laserem");
add("sheet", "plech", "ohyb", "ohýbání", "sheet", "bending", "blech", "biegen");
add("print", "tisk", "3dtisk", "print", "printing", "druck", "3ddruck");
const LIMITS = new Set(["meze", "limity", "limits", "grenzen", "grenzwerte"]);
const PART = new Set(["dil", "part", "teil"]);
const KEY: Record<string, DfmLimitKey> = Object.fromEntries(LIMIT_KEYS.map((k) => [k.toLowerCase(), k]));

export const dfmUsage = () => tr('vyrobitelnost [díl "A"] [obrábění | drát | laser | plech | tisk | auto] [mez=hodnota …] · vyrobitelnost meze');

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parseDfmLine(line: string): DfmCmd | null {
  const w = [...line.trim().matchAll(/"([^"]*)"|„([^“”"]*)[“”"]|(\S+)/g)].map((m) => ({ w: m[1] ?? m[2] ?? m[3], q: m[3] === undefined }));
  if (!w.length || w[0].q || !HEAD.has(fold(w[0].w).replace(/:$/, ""))) return null;
  const cmd: DfmCmd = { op: "check", tech: "auto", limits: {} };
  for (let i = 1; i < w.length; i++) {
    const t = fold(w[i].w);
    if (!w[i].q && PART.has(t) && w[i + 1]) cmd.part = w[++i].w;
    else if (!w[i].q && LIMITS.has(t)) cmd.op = "limits";
    else if (!w[i].q && t === "3d" && w[i + 1]) continue;
    else if (!w[i].q && TECH[t]) cmd.tech = TECH[t];
    else {
      const m = /^([a-z]+)=(.+)$/i.exec(w[i].w);
      const k = m && KEY[m[1].toLowerCase()];
      if (!m || !k) throw new Error(tr("vyrobitelnost: nerozumím „{0}“ – {1}", w[i].w, m ? tr("meze: {0}", LIMIT_KEYS.join(", ")) : dfmUsage()));
      const v = Number(m[2].replace(",", "."));
      const d = DFM_LIMITS[k];
      if (!Number.isFinite(v) || v < d.min || v > d.max) throw new Error(tr("vyrobitelnost: {0} musí být číslo {1} až {2}", k, d.min, d.max));
      cmd.limits[k] = v;
    }
  }
  return cmd;
}

export const DFM_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: 'vyrobitelnost [díl "A"] [obrábění | drát | laser | plech | tisk | auto] [mez=hodnota …] · vyrobitelnost meze',
    en: 'manufacturability [part "A"] [machining | wire | laser | sheet | print | auto] [limit=value …] · manufacturability limits',
    de: 'fertigbarkeit [teil "A"] [zerspanung | draht | laser | blech | druck | auto] [grenze=wert …] · fertigbarkeit grenzen',
    desc: tr("kontrola vyrobitelnosti dílu podle technologie (bez zadání podle dílu): hluboké a malé díry, díry u hrany a u ohybu, vnitřní rohy, tenké stěny, výběh závitů, nedostupné plochy, poloměry ohybů, tolerance; nálezy jen upozorňují (nic neblokují) a každý říká kde, proč a návrh; co nejde určit, je vypsané zvlášť; mez v příkazu (holeDepth=8) platí jen pro tento běh"),
  },
];
