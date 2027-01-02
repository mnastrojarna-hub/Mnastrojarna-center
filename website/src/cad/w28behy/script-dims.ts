/**
 * AU28-12: ruční kóty listu v textovém skriptu. Převodník je dřív vynechal a řekl jen jejich počet – příjemce pak měl list,
 * na kterém chyběla kóta, a nevěděl která (navíc smazaná zůstala i vygenerovaná kóta, kterou ruční nahradila). Teď se ruční
 * kóta pravoúhlého pohledu zapíše příkazem `výkres kóta …` a všechno, co zapsat nejde, se VYJMENUJE: co, kde, proč a čím doplnit.
 */
import { dimDetailRef, dimLabel, isRadialDim, type DimAnn } from "../drawing";
import { annLabel, annViewName, dimValue } from "../drawing-marks";
import { parseAgentText } from "../agent";
import { tr } from "../i18n";
import type { DrawingAnnotation, DrawingDoc } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/** jedna nepřenesená položka (JSON `entries[].data.lost`) */
export type LostItem = { kind: string; what: string; sheet: string; view: string; why: string; fix?: string };
type Words = { li: 0 | 1 | 2; n(v: number): string; q(s: string, always?: boolean): string | null };

const VIEW: Record<string, readonly [string, string, string]> = {
  front: ["přední", "front", "vorne"],
  back: ["zadní", "back", "hinten"],
  top: ["horní", "top", "oben"],
  bottom: ["spodní", "bottom", "unten"],
  left: ["levý", "left", "links"],
  right: ["pravý", "right", "rechts"],
};
const KIND: Record<string, readonly [string, string, string]> = {
  horizontal: ["vodorovně", "horizontal", "horizontal"],
  vertical: ["svisle", "vertical", "vertikal"],
  aligned: ["šikmo", "aligned", "schräg"],
  diameter: ["průměr", "diameter", "durchmesser"],
  radius: ["poloměr", "radius", "radius"],
  angle: ["úhel", "angle", "winkel"],
};
const W = {
  dim: ["výkres kóta", "drawing dimension", "zeichnung bemaßung"],
  view: ["pohled", "view", "ansicht"],
  center: ["střed", "center", "mitte"],
  angle: ["úhel", "angle", "winkel"],
  offset: ["odsazení", "offset", "abstand"],
} as const;

/** údaje kóty, které příkaz nese nebo si je list dopočítá; cokoli navíc je ztráta */
const CARRIED = new Set(["id", "no", "by", "type", "view", "kind", "a", "b", "a2", "b2", "c", "r", "ang", "offset", "text", "fref", "snap", "covers", "geo", "edge", "slide", "det"]);
const EXTRA = (k: string): string =>
  k === "tolerance" || k === "suffix" ? tr("tolerance") : k === "prefix" ? tr("předpona") : k === "rev" ? tr("revize") : k === "aux" || k === "role" || k === "paren" ? tr("druh kóty") : k === "src" ? tr("zdroj kóty") : k === "places" ? tr("desetinná místa") : k;

const kindName = (a: DrawingAnnotation): string =>
  a.type === "dim" ? tr("kóta") : a.type === "callout" ? tr("popis") : a.type === "roughness" ? tr("drsnost") : a.type === "gdt" ? tr("geometrická tolerance") : a.type === "datum" ? tr("základna") : a.type === "arclen" ? tr("délka oblouku") : a.type === "centerline" ? tr("osa nebo značka středu") : a.type === "cloud" ? tr("obláček revize") : tr("poznámka");

const label = (a: DrawingAnnotation): string => {
  try {
    return a.type === "dim" ? dimLabel(a, dimValue([], a)) : annLabel([], a).replace(/\s+/g, " ").slice(0, 60);
  } catch (e) {
    noteBug(e, "script-dims.label");
    return "";
  }
};

/** řádek `výkres kóta …`; null = tuhle kótu příkaz nezapíše */
function line(a: DimAnn, o: Words): string | null {
  // kóta v detailu je uložená na listu, měřená místa ale nese v souřadnicích rodičovského pohledu
  const det = "a" in a && a.kind !== "angle" ? dimDetailRef(a) : undefined;
  const view = det ? ([`detail ${det.label}`, `detail ${det.label}`, `detail ${det.label}`] as const) : VIEW[a.view];
  const kind = KIND[a.kind];
  if (!view || !kind) return null;
  const r = (v: number) => o.n(Math.round(v * 1e6) / 1e6 + 0);
  const p = (v: readonly number[]) => `${r(v[0])} ${r(-v[1])}`; // list má osu y dolů, příkaz nahoru
  const w = (k: keyof typeof W) => W[k][o.li];
  const body =
    isRadialDim(a)
      ? `${w("center")} ${p(a.c)} r ${r(a.r)}${a.ang !== undefined ? ` ${w("angle")} ${r(-a.ang)}` : ""}`
      : a.kind === "angle"
        ? `${p(a.a)} ${p(a.b)} ${p(a.a2)} ${p(a.b2)}`
        : det
          ? `${p(det.p1)} ${p(det.p2)}`
          : `${p(a.a)} ${p(a.b)}`;
  let text = "";
  if (a.text !== undefined) {
    const q = o.q(a.text, true);
    if (q === null) return null;
    text = ` text ${q}`;
  }
  const l = `${w("dim")} ${kind[o.li]} ${w("view")} ${view[o.li]} ${body} ${w("offset")} ${r(a.offset)}${text}`;
  const pr = parseAgentText(l);
  const op = pr.ops[0];
  return !pr.errors.length && pr.ops.length === 1 && op.k === "drawingCmd" && op.cmd.k === "mdim" && op.cmd.dim.view === (det ? `detail:${det.label}` : a.view) ? l : null;
}

export function manualDims(s: DrawingDoc, o: Words): { lines: string[]; lost: LostItem[] } {
  const lines: string[] = [];
  const lost: LostItem[] = [];
  for (const a of s.annotations ?? []) {
    if (a.auto) continue;
    const view = annViewName(a.view, s.options as never);
    const item = (why: string, fix?: string): LostItem => ({ kind: kindName(a), what: label(a), sheet: s.name, view, why, ...(fix ? { fix } : {}) });
    const l = a.type === "dim" ? line(a, o) : null;
    if (l === null) {
      lost.push(item(a.type === "dim" ? tr("kótu v tomhle pohledu příkaz výkres kóta nezapíše") : tr("převodník tenhle druh nezapisuje")));
      continue;
    }
    lines.push(l);
    const more = [...new Set(Object.entries(a).filter(([k, v]) => !CARRIED.has(k) && v !== undefined && v !== false && v !== "").map(([k]) => EXTRA(k)))];
    if (more.length) lost.push(item(tr("kóta se přenese bez údajů: {0}", more.join(", ")), tr("po přečtení je doplň na kótě {0} (výkres tolerance, výkres upravit)", label(a))));
  }
  return { lines, lost };
}

export const lostText = (x: LostItem): string => `${x.kind} ${x.what} (${x.sheet}, ${x.view}): ${x.why}${x.fix ? ` – ${x.fix}` : ""}`;
