/**
 * Vlna 26 (V26-05): tepelné zpracování, tvrdost a povrchová úprava ze ZADÁNÍ do buněk razítka. Nic se nenavrhuje – bere se
 * doslovný text zadání („cementovat a kalit“, „58–60 HRC“, „černit“); bez zmínky v zadání zůstávají buňky prázdné.
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";

export type TreatKey = "heatTreatment" | "hardness" | "surfaceTreatment";
export type Treatments = Partial<Record<TreatKey, string>>;

/** písmena bez diakritiky, stejná délka (poloha v původním textu zůstává) */
const fold = (s: string) => Array.from(s, (c) => { const b = c.normalize("NFD")[0].toLowerCase(); return b.length === c.length ? b : c; }).join("");
const join = (words: string) => new RegExp(`\\b(?:${words})(?:\\s*(?:,|\\+|a|and|und)\\s*(?:${words}))*`, "g");
const HEAT = join("(?:povrchove |indukcne |zakal\\w* a |case[- ]|through[- ]|induction[- ])?(?:kal(?:it|en|eno|ena|eny|ene|eni|te)\\b|zakal\\w*|cement\\w*|nitrid\\w*|nitrocement\\w*|zuslecht\\w*|popou?st\\w*|popustit|zih(?:at|an\\w*)|harden\\w*|carburi\\w*|nitrid\\w*|temper(?:ed|ing)\\b|quench\\w*|anneal\\w*|(?:ge|einsatz|induktiv)?hart(?:en|et)\\b|einsatzgehart\\w*|gehart\\w*|nitrier\\w*|vergut\\w*|gegluht\\w*|angelassen)");
const SURFACE = join("cern(?:it|en|eno|ena|eny|ene|eni)\\b|br[uy]n[iy]r\\w*|brunier\\w*|(?:galvanicky |zarove )?(?:po)?zink\\w*|elox\\w*|(?:po)?nikl\\w*|(?:po)?chrom(?:ovat|ovan\\w*|ovani)\\b|(?:tvrde? )chrom\\w*|fosfat\\w*|(?:na)?lakov\\w*|komaxit\\w*|praskov\\w* lak\\w*|black oxid\\w*|blacken\\w*|(?:zinc|nickel|chrome)[- ]plat\\w*|galvani[sz]ed|anodi[sz]\\w*|phosphat\\w*|powder[- ]coat\\w*|painted|verzink\\w*|eloxier\\w*|vernick\\w*|verchrom\\w*|phosphatier\\w*|lackier\\w*|pulverbeschicht\\w*|(?:povlak(?:ovat|ovan\\w*)? )(?:tin|tialn|ticn|dlc|pvd|crn)\\b");
const HARD = /(?<![\d.,])\d{2,3}(?:\s*(?:[–-]|az|to|bis)\s*\d{2,3}|\s*(?:±|\+)\s*\d{1,2})?\s*(?:hrc|hrb|hbw?|hv\s?\d{0,2})\b/g;
/** zákaz („bez kalení“, „not hardened“) nebo normalizovaný díl („kalený kolík ISO 8734“) údajem dílu není */
const NOT = /(?:\bbez|\bne|\bnesmi byt|\bnot|\bno|\bwithout|\bohne|\bnicht|\bkein\w*)\s+(?:\w+\s+)?$/;
const BOUGHT = /^\s*(?:\w+\s+){0,2}(?:iso|din|en|csn)\s*\d/;

function first(t: string, re: RegExp): string | null {
  const f = fold(t);
  for (const m of f.matchAll(re)) {
    if (NOT.test(f.slice(0, m.index)) || BOUGHT.test(f.slice(m.index + m[0].length))) continue;
    return t.slice(m.index, m.index + m[0].length).replace(/\s+/g, " ").trim();
  }
  return null;
}

/** údaje úprav doslova ze zadání; pozdější doplněk zadání má přednost */
export function briefTreatments(texts: readonly string[]): Treatments {
  const out: Treatments = {};
  for (const t of texts)
    for (const [k, re] of [["heatTreatment", HEAT], ["hardness", HARD], ["surfaceTreatment", SURFACE]] as const) {
      const v = first(t, re);
      if (v) out[k] = v;
    }
  return out;
}

const LABEL: Record<TreatKey, () => string> = { heatTreatment: () => tr("Tepelné zpracování"), hardness: () => tr("Tvrdost"), surfaceTreatment: () => tr("Povrchová úprava") };
const FIELD: Record<TreatKey, () => string> = { heatTreatment: () => tr("tepelné"), hardness: () => tr("tvrdost"), surfaceTreatment: () => tr("povrch") };

/** doplní prázdné buňky razítka údaji zadání; vlastní hodnotu nepřepisuje */
export function fillTreatments(meta: Record<string, unknown>, texts: readonly string[]): { meta: Record<string, unknown>; added: string[] } {
  const t = briefTreatments(texts);
  const next = { ...meta };
  const added: string[] = [];
  for (const [k, v] of Object.entries(t) as [TreatKey, string][]) {
    if (String(meta[k] ?? "").trim()) continue;
    next[k] = v;
    added.push(`${LABEL[k]()}: ${v}`);
  }
  return { meta: next, added };
}

export type TreatGap = { label: string; want: string; field: string };
/** úpravy ze zadání, které na výkrese dílu nejsou (razítko žádného listu, oblastní úprava plochy ani poznámka) */
export function treatmentGaps(texts: readonly string[], doc: CadDoc): TreatGap[] {
  if (doc.kind === "assembly" || doc.kind === "draft" || !doc.drawings?.length) return [];
  const t = briefTreatments(texts);
  const metas = doc.drawings.map((s) => s.meta as Record<string, unknown>);
  const free = fold([...metas.map((m) => String(m.note ?? "")), ...(doc.functional ?? []).filter((f) => f.kind === "treatment" || f.kind === "note").map((f) => f.text ?? "")].join(" | "));
  const local = (k: TreatKey) => (doc.functional ?? []).some((f) => f.kind === "treatment" && (f.what === "surface") === (k === "surfaceTreatment"));
  return (Object.entries(t) as [TreatKey, string][])
    .filter(([k, v]) => !metas.some((m) => String(m[k] ?? "").trim()) && !local(k) && !free.includes(fold(v)))
    .map(([k, v]) => ({ label: LABEL[k](), want: v, field: FIELD[k]() }));
}

/** nález předání: zadání úpravu uvádí, výkres ne → bod K POTVRZENÍ */
export const treatmentFindings = (texts: readonly string[], doc: CadDoc): { kind: "added"; text: string }[] =>
  treatmentGaps(texts, doc).map((g) => ({ kind: "added", text: tr('{0} ze zadání („{1}“) na výkrese chybí; doplň: výkres razítko {2}="{1}"', g.label, g.want, g.field) }));
