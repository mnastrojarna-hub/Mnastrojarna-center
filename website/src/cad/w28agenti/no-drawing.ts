/**
 * Díl bez výkresu pro agenty (BD28-14): „nakresli bez výkresu“ = model s tolerancemi na plochách, barvami a legendou.
 * Co zadání říká o celém dílu, se čte tady; plocha určená slovy se neodhaduje – chybí v ní, která to je.
 */
import { tr } from "../i18n";
import { modelTolLines, type PartSpec, type Side } from "./task-spec";

const WORDS = /(?:místo|namísto)\s+výkres|(?:instead\s+of|rather\s+than)\s+(?:an?\s+|the\s+)?(?:2D\s+)?drawing|(?:an)?statt\s+(?:einer\s+)?zeichnung|(?:jen|pouze|only|nur)\s+(?:3D[\s-]*)?model\p{L}*\s+(?:s|with|mit)\s+(?:tolerancemi|tolerances|toleranzen)|bez\s+výkres|bezvýkres|bez\s+vykres|without\s+(?:an?\s+|any\s+)?(?:2D\s+)?drawing|drawing-?less|no\s+(?:2D\s+)?drawing|model[-\s]based\s+defin|\bMBD\b|\bPMI\b|ohne\s+(?:eine\s+)?zeichnung|zeichnungslos/iu;
export const saysNoDrawing = (brief: string | undefined): boolean => !!brief && WORDS.test(brief);
export const scriptHasSpec = (s: string): boolean => /^\s*(?:tolerance|toleranz)\s+(?:ploch\p{L}*|face|fläche|obecná|general|allgemein\p{L}*)(?=\s)/imu.test(s);

const ALL = /(?:všech\p{L}*|celý|ostatní|obecn\p{L}*|all|general|other|alle|übrige|allgemein\p{L}*)[^,;.]*$/iu;
const FACE = /ploch|stran|dír|děr|otvor|čel|dosed|čep|face|surface|side|hole|bore|fläche|seite|bohrung/iu;
const ROUND = /dír|děr|otvor|čep|hole|bore|shaft|bohrung|welle|válcov|cylind|zylind/iu;
const SIDE: [Side, RegExp][] = [
  ["bottom", /(?<!\p{L})(?:spodn\p{L}*|dolní\p{L}*|dole|spodek|spodku|zespodu|zespod|bottom|lower|underside|unten|unterseite|untere\p{L}*)(?!\p{L})/iu],
  ["top", /(?<!\p{L})(?:horní\p{L}*|nahoře|vršek|shora|top|upper|oben|oberseite|obere\p{L}*)(?!\p{L})/iu],
  ["left", /(?<!\p{L})(?:lev(?:á|é|ou)\s+(?:ploch|stran|bočn)\p{L}*|left\s+(?:face|side|surface)|linke\p{L}*\s+(?:fläche|seite))/iu],
  ["right", /(?<!\p{L})(?:prav(?:á|é|ou)\s+(?:ploch|stran|bočn)\p{L}*|right\s+(?:face|side|surface)|rechte\p{L}*\s+(?:fläche|seite))/iu],
  ["front", /(?<!\p{L})(?:přední\s+(?:ploch|stran)\p{L}*|front\s+(?:face|side|surface)|vordere\p{L}*\s+(?:fläche|seite))/iu],
  ["back", /(?<!\p{L})(?:zadní\s+(?:ploch|stran)\p{L}*|(?:back|rear)\s+(?:face|side|surface)|hintere\p{L}*\s+(?:fläche|seite))/iu],
];
const sidesIn = (t: string): Side[] => (ROUND.test(t) ? [] : SIDE.filter(([, re]) => re.test(t)).map(([s]) => s));

/**
 * Obecná tolerance, drsnost a rovinnost ze zadání. Strana řečená ve stejném úseku věty („dosedací plocha dole Ra 0,8, rovinnost
 * 0,02“) platí; plocha, ze které strana neplyne, je otázka, ne odhad.
 */
export function generalOfBrief(brief: string, p?: Pick<PartSpec, "shape" | "hub">): Pick<PartSpec, "general_tolerance" | "roughness"> & { faces: NonNullable<PartSpec["faces"]>; missing: string[] } {
  const g = /ISO\s*2768(?:-1)?\s*[-–]?\s*([fmcv])\s*([HKL])?(?![\p{L}\d])/iu.exec(brief);
  const out: ReturnType<typeof generalOfBrief> = { faces: [], missing: [] };
  if (g) out.general_tolerance = `ISO 2768-${g[1].toLowerCase()}${(g[2] ?? "").toUpperCase()}`;
  const ok = (s: Side) => !p || p.shape === "plate" || ((p.shape === "disc" || p.shape === "tube") && (s === "bottom" || (s === "top" && !p.hub)));
  let last: { sides: Side[]; end: number } | null = null;
  for (const m of brief.matchAll(/(?<!\p{L})(Ra|rovinnost\p{L}*|flatness|ebenheit)\s*(?:do\s+|of\s+|von\s+|max\.?\s*)?(\d+(?:[.,]\d+)?)/giu)) {
    const before = /[^,;.]*$/u.exec(brief.slice(0, m.index))![0];
    const after = /^\s*(?:µm|um|mm)?\s*((?:na|on|an|auf)\s[^,;.]*)/iu.exec(brief.slice(m.index + m[0].length))?.[1] ?? "";
    const v = Number(m[2].replace(",", "."));
    const ra = m[1].toLowerCase() === "ra";
    const joined: Side[] = last && /^[\s,;a+&]*(?:and|und)?\s*$/iu.test(brief.slice(last.end, m.index)) ? last.sides : [];
    const own = sidesIn(before);
    const sides = own.length ? own : sidesIn(after).length ? sidesIn(after) : ROUND.test(before + after) ? [] : joined;
    if (sides.length && sides.every(ok)) {
      for (const side of sides) {
        const f = out.faces.find((x) => x.side === side) ?? out.faces[out.faces.push({ side }) - 1];
        f[ra ? "roughness" : "flatness"] = v;
      }
      last = { sides, end: m.index + m[0].length };
    } else if (!ra) out.missing.push(tr("rovinnost {0}: napiš stranu do pole faces (side, flatness), nebo pošli tolerance plocha ve script", m[2]));
    else if (!ALL.test(before) && (FACE.test(before + after) || out.roughness !== undefined)) out.missing.push(tr("drsnost {0}: napiš stranu do pole faces (side, roughness), nebo pošli tolerance plocha ve script", `Ra ${m[2]}`));
    else out.roughness = v;
  }
  return out;
}

export const DISMISS = "barvy odmítnout vše";
/** příkazy po modelu: údaje na plochy, barvy, návrhy programu bez pokynu ven, STEP a legenda */
export const noDrawingLines = (p: PartSpec | null): string[] => [...(p ? modelTolLines(p) : []), "barvy podle tolerancí", DISMISS, "bez výkresu balíček"];
export const DEFAULT_GENERAL = "ISO 2768-mK";
