/**
 * Vlna 26 (V26-09): strojařskost listu 0–100 – měřeno ze SKUTEČNÉHO souboru (PDF přečtené zpět), ne z voleb listu.
 *
 * Měřítko se nepřebírá z razítka: změří se délky čar kót proti jejich hodnotám. Značka promítání, popisy řezů a detailů,
 * buňky razítka, drsnost, překryvy textů a šířky kót se hledají mezi tím, co je v souboru nakreslené. Jediný údaj, který
 * z papíru poznat nejde – kolik rozměrů dílu na listu chybí – dodá kontrola úplnosti kót (R8).
 *
 * Každá ztráta nese konkrétní příkaz opravy (V26-10): agent i člověk vidí, co udělat dál.
 */
import type { TreatGap } from "./treatment";
import { lineWidthOf, type RbPage, type RbText } from "../drawing-readback";
import { STANDARD_SCALES } from "../drawing";
import { parseFit } from "../drawing-fits";
import { fieldLabel, type TitleBlockInfo } from "../title-block";
import { tr } from "../i18n";
import type { Vec2 } from "../types";
import { normFinds, type NormInfo } from "./norm";

export type ScoreKey = "format" | "scale" | "projection" | "surface" | "title" | "details" | "overlaps" | "dims" | "lying" | "preview" | "style" | "norm";
export type ScoreLoss = { key: ScoreKey; pts: number; text: string; fix: string; /** druh ztráty pro radu po `výkres auto` (w28vykresy2/after-auto.ts) */ tag?: "overlap" | "frame" | "tight" };
export type Score = { total: number; max: Record<ScoreKey, number>; losses: ScoreLoss[]; /** změřené hodnoty */ seen: { format: string; scale: number | null; dims: number; overlaps: number } };

export const SCORE_MAX: Record<ScoreKey, number> = { format: 8, scale: 10, projection: 10, surface: 10, title: 10, details: 6, overlaps: 12, dims: 10, lying: 4, preview: 4, style: 4, norm: 12 };
const NAME: Record<ScoreKey, () => string> = {
  format: () => tr("formát"), scale: () => tr("měřítko"), projection: () => tr("promítání a popisy pohledů"), surface: () => tr("drsnost"), title: () => tr("razítko"), details: () => tr("detaily"),
  overlaps: () => tr("překryvy"), dims: () => tr("kótování"), lying: () => tr("poloha dlouhého dílu"), preview: () => tr("3D náhled"), style: () => tr("styl čar a písma"), norm: () => tr("norma"),
};

const FORMATS: [string, number, number][] = [["A4", 210, 297], ["A3", 297, 420], ["A2", 420, 594], ["A1", 594, 841], ["A0", 841, 1189]];
const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

/** obdélník textu na papíře (změřená šířka z PDF) */
function boxOf(t: RbText): [number, number, number, number] {
  const w = t.w ?? t.s.length * t.size * 0.55;
  const x0 = t.anchor === "middle" ? -w / 2 : t.anchor === "end" ? -w : 0;
  const a = (t.rot * Math.PI) / 180;
  const q = [[x0, 0], [x0 + w, 0], [x0, -t.size * 0.75], [x0 + w, -t.size * 0.75]].map(([x, y]) => [t.x + x * Math.cos(a) - y * Math.sin(a), t.y + x * Math.sin(a) + y * Math.cos(a)]);
  return [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
}
const midOf = (t: RbText): Vec2 => {
  const b = boxOf(t);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
};

type Seg = [Vec2, Vec2];
const segsOf = (p: RbPage): Seg[] => p.lines.flatMap((l) => l.slice(1).map((q, i): Seg => [l[i], q]));

export type MeasuredDim = { value: number; dir: "h" | "v"; len: number; text: string; tolerated: string | null; dia: boolean; at: Vec2 };
/** délkové kóty z papíru: číslo a vodorovná / svislá čára pod ním, změřená délka čáry kóty mezi šipkami */
export function measuredDims(p: RbPage): MeasuredDim[] {
  const segs = segsOf(p);
  // hroty šipek (vyplněné trojúhelníky)
  const tips = p.fills.filter((f) => f.length >= 3 && f.length <= 6).map((f): Vec2[] => f);
  const nearTip = (q: Vec2) => tips.some((t) => t.some((x) => Math.hypot(x[0] - q[0], x[1] - q[1]) < 0.3));
  // kótovací čáry: vodorovné a svislé úsečky se šipkami na obou koncích – jednou, ne u každého textu tabulky děr (RZ28-08)
  const lines = [0, 1].map((k) => segs.filter(([a, b]) => Math.abs(a[1 - k] - b[1 - k]) <= 0.05 && Math.abs(a[k] - b[k]) >= 0.5 && nearTip(a) && nearTip(b)));
  const out: MeasuredDim[] = [];
  for (const t of p.texts) {
    const m = /^\(?(?:\d+×\s*)?(S?Ø)?\s*(\d+(?:[.,]\d+)?)\s*([A-Za-z]{1,2}\d{1,2}|±\s*[\d.,]+)?\??\s*\)?(?:\s*\(=[\d.,]+\))?$/.exec(t.s.trim());
    if (!m || t.size < 2.4) continue;
    const vert = Math.abs(Math.abs(t.rot) - 90) < 1;
    if (!vert && Math.abs(t.rot) > 1) continue;
    const c = midOf(t);
    let best: { len: number; d: number } | null = null;
    const k = vert ? 1 : 0;
    for (const [a, b] of lines[k]) {
      const len = Math.abs(a[k] - b[k]);
      const d = a[1 - k] - c[1 - k];
      // čára kóty pod textem (vodorovná) / vpravo od textu (svislá), 1–4 mm; text uprostřed čáry
      if (d < 0.8 || d > 4.2 || Math.abs((a[k] + b[k]) / 2 - c[k]) > Math.max(1, len * 0.02)) continue;
      if (!best || d < best.d) best = { len, d };
    }
    if (best) out.push({ value: num(m[2]), dir: vert ? "v" : "h", len: best.len, text: t.s.trim(), tolerated: m[3] && parseFit(m[3]) ? m[3] : (m[3] ?? null), dia: !!m[1], at: c });
  }
  return out;
}

const isStd = (s: number) => STANDARD_SCALES.some((x) => Math.abs(x - s) < 1e-3 * x);
const scaleOf = (s: string): number | null => {
  const m = /(\d+(?:[.,]\d+)?)\s*:\s*(\d+(?:[.,]\d+)?)/.exec(s);
  return m ? num(m[1]) / num(m[2]) : null;
};

/** hodnota buňky razítka: texty pod popiskem (popisek 2 mm, hodnota pod ním) */
function cellText(p: RbPage, key: string): string | null {
  const label = fieldLabel(key);
  const l = p.texts.find((t) => t.s.trim() === label && t.size < 2.6);
  if (!l) return null;
  const x = boxOf(l)[0];
  const row = p.texts.filter((t) => t.size < 2.6 && Math.abs(t.y - l.y) < 0.6 && boxOf(t)[0] > x + 0.5).map((t) => boxOf(t)[0]);
  const x1 = Math.min(...row, x + 90);
  return p.texts.filter((t) => t !== l && t.size >= 2.3 && t.y > l.y && t.y < l.y + 11 && boxOf(t)[0] >= x - 1 && boxOf(t)[0] < x1 - 0.5).map((t) => t.s.trim()).filter(Boolean).join(" ");
}

const WORD: Record<string, string> = { name: "název", number: "číslo", material: "materiál", date: "datum", revision: "revize", author: "kreslil" };

export function scorePage(p: RbPage, x: { /** chybějící rozměry dílu (R8) */ missing?: number; /** kóty těsně u rámu (V26-01) */ atFrame?: number; /** překryvy přesné kontroly listu, jehož soubor prošel zpětným čtením (R19) */ overlaps?: number; assembly?: boolean; /** směry šraf, které řez sestavy potřebuje (`DrawingResult.hatchDirs`) */ hatchDirs?: number; /** délka dílu vodorovně v hlavním pohledu [mm] – délka zapsaná souřadnicovými kótami jako kóta z papíru poznat nejde (MO28-74) */ wide?: number; /** pohled s přerušením – kóta přes přerušení měřítko neukazuje */ broken?: boolean; /** vlastní razítko firmy (vlna 28): políčka se hledají podle údajů listu, ne podle popisků */ title?: TitleBlockInfo; /** co z papíru poznat nejde pro kontrolu norem (norm.ts) */ norm?: NormInfo; /** obsah listu, který v souboru chybí (R19) */ mismatch?: string[]; /** pohledy mimo průmět bez označení (V26-04) */ askew?: string[]; /** úpravy ze zadání, které výkres neuvádí (V26-05) */ treat?: TreatGap[] } = {}): Score {
  const own = x.title?.keys ? x.title : null;
  const at = (key: string): string | null => {
    if (!own?.keys!.includes(key)) return cellText(p, key);
    // zda hodnota v souboru opravdu je, hlídá porovnání souboru s listem (mismatch)
    return own.fields.find((f) => f.key === key)?.value.trim() ?? "";
  };
  const losses: ScoreLoss[] = [];
  const lose = (key: ScoreKey, pts: number, text: string, fix: string, tag?: ScoreLoss["tag"]) => {
    const left = SCORE_MAX[key] - losses.filter((l) => l.key === key).reduce((n, l) => n + l.pts, 0);
    const k = Math.min(left, pts);
    if (k > 0) losses.push({ key, pts: k, text, fix, ...(tag ? { tag } : {}) });
  };
  const dims = measuredDims(p);
  const lens = dims.filter((d) => d.value > 0 && d.len > 1);

  // měřítko změřené na papíře: nejčastější poměr délka čáry / hodnota
  const votes = new Map<number, number>();
  for (const d of lens) {
    const s = d.len / d.value;
    const k = STANDARD_SCALES.find((q) => Math.abs(q - s) < Math.max(0.012 * q, (0.15 / d.value))) ?? Math.round(s * 1000) / 1000;
    votes.set(k, (votes.get(k) ?? 0) + d.len);
  }
  // přerušený pohled: délková kóta přes přerušení je na papíře kratší než její hodnota – o měřítku rozhodují ostatní kóty (MO28-80)
  const top = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const said = at("scale");
  const saidS = said ? scaleOf(said) : null;
  const scale = x.broken && saidS && [...votes.keys()].some((k) => Math.abs(k - saidS) < 0.02 * saidS) ? saidS : top;

  // --- formát
  const [w, h] = [Math.min(p.w, p.h), Math.max(p.w, p.h)];
  const fmt = FORMATS.find(([, a, b]) => Math.abs(a - w) < 1 && Math.abs(b - h) < 1);
  if (!fmt) lose("format", 10, tr("list {0} × {1} mm není formát ISO 216", Math.round(p.w), Math.round(p.h)), "výkres auto");
  else if (!["A4", "A3"].includes(fmt[0])) {
    // větší list má důvod jen, když by se díl na A3 ani v 1:2 nevešel
    const big = Math.max(0, ...dims.map((d) => d.value));
    // samostatný řez (lomený řez přes všechny díry) potřebuje místo navíc
    const extra = p.texts.some((t) => /^\S+\s+([A-Z])\s*[–-]\s*\1/.test(t.s.trim()));
    // rotační díl: řez a čelní pohled vedle sebe – délka i průměr v 1:2 a řady kót se na šířku A3 nevejdou (MO28-99)
    const most = (dir: "h" | "v") => Math.max(0, ...dims.filter((d) => d.dir === dir).map((d) => d.value));
    const cutBeside = extra || p.texts.some((t) => /^([A-Z])\s*[–−-]\s*\1$/.test(t.s.trim()));
    const pairWide = cutBeside && dims.some((d) => d.dia) && (most("h") + most("v")) * 0.5 + 100 > 390;
    if (big * 0.5 < (extra ? 240 : 300) && !x.assembly && !pairWide) lose("format", 7, tr("{0} pro díl {1} mm – vejde se na menší formát", fmt[0], big), "výkres auto A3");
  }
  if (at("format") && fmt && at("format") !== fmt[0]) lose("format", 4, tr("razítko uvádí formát {0}, list je {1}", at("format")!, fmt[0]), "výkres auto");

  // --- měřítko
  if (!saidS) lose("scale", 6, tr("v razítku chybí hlavní měřítko"), "výkres měřítko auto");
  else if (!isStd(saidS)) lose("scale", 8, tr("měřítko {0} není z řady ISO 5455", said!), "výkres auto");
  if (saidS && scale && Math.abs(scale - saidS) > 0.02 * saidS) lose("scale", 6, tr("na papíře změřeno měřítko {0}, razítko uvádí {1}", scale, said!), "výkres přepočítat");
  else if (!scale && !x.assembly) lose("scale", 3, tr("měřítko nejde na papíře ověřit – žádná délková kóta"), "kótovat chytře");

  // --- promítání: značka v buňce, popisy řezů a detailů odpovídají čarám řezu
  const pl = p.texts.find((t) => t.s.trim() === fieldLabel("projection") && t.size < 2.6);
  const inCell = pl ? p.lines.filter((l) => l.length > 12 && l.every((q) => q[0] > pl.x - 2 && q[0] < pl.x + 56 && q[1] > pl.y - 4 && q[1] < pl.y + 16)) : [];
  const ownSign = own?.keys!.includes("projection") ? p.lines.filter((l) => l.length > 12 && l.every((q) => q[0] > own.x && q[0] < own.x + own.w && q[1] > own.y && q[1] < own.y + own.h)).length : 0;
  if (inCell.length < 2 && ownSign < 2) lose("projection", 5, tr("v razítku chybí značka promítání"), "výkres promítání E");
  const T = p.texts.map((t) => ({ t, s: t.s.trim() }));
  const letters = T.filter((q) => /^[A-Z]$/.test(q.s) && q.t.size >= 3.4);
  const sections = T.filter((q) => /^([A-Z])\s*[–-]\s*\1(?:\s|$|\()/.test(q.s));
  for (const s of sections) {
    const l = s.s[0];
    if (letters.filter((q) => q.s === l).length < 2) lose("projection", 4, tr("řez {0} nemá na listu čáru řezu se dvěma písmeny", s.s), "výkres auto");
  }
  const details = T.filter((q) => /^DETAIL\s+[A-Z]/i.test(q.s) || /^(Detail|EINZELHEIT|Einzelheit)\s+[A-Z]/.test(q.s));
  for (const d of details) {
    if (!scaleOf(d.s) || !isStd(scaleOf(d.s)!)) lose("projection", 3, tr("„{0}“ nemá normalizované měřítko v popisu", d.s), "výkres auto");
    const l = /\b([A-Z])\b(?!.*\b[A-Z]\b)/.exec(d.s.replace(/\(.*$/, ""))?.[1];
    if (l && !letters.some((q) => q.s === l)) lose("projection", 3, tr("detail {0} nemá na pohledu kružnici s písmenem", l), "výkres auto");
  }

  for (const v of x.askew ?? []) lose("projection", 4, tr("pohled „{0}“ není zarovnaný v průmětu s hlavním pohledem a nemá označení", v), "výkres auto");

  // --- drsnost: obecná v razítku, vlastní u lícovaných průměrů IT ≤ 8
  const gen = at("roughness");
  if (!gen || !/R[az]\s*\d/.test(gen)) lose("surface", 7, tr("chybí obecná drsnost u razítka"), "výkres drsnost Ra 3,2");
  const marks = T.filter((q) => /^R[az]\s*\d/.test(q.s) && q.t.size >= 2.8 && q.s !== gen && !(gen ?? "").includes(q.s)).length;
  const fits = new Set(T.flatMap((q) => [...q.s.matchAll(/Ø\s*(\d+(?:[.,]\d+)?)\s*([A-Za-z]{1,2})(\d{1,2})(?!\d)/g)].filter((m) => Number(m[3]) <= 8 && Number(m[3]) >= 1).map((m) => m[1])));
  if (fits.size && marks < fits.size) lose("surface", 5, tr("lícovaný průměr bez vlastní drsnosti: {0} z {1}", fits.size - marks, fits.size), "výkres auto");
  for (const g of x.treat ?? []) lose("surface", 5, tr("{0} ze zadání („{1}“) na výkrese chybí", g.label, g.want), `výkres razítko ${g.field}="${g.want}"`);

  // --- razítko: žádná povinná buňka prázdná („?“ = přiznaně chybí)
  for (const [k, fix] of [["name", 'výkres razítko název="…"'], ["number", 'výkres razítko číslo="…"'], ["material", "materiál …"], ["mass", "výkres přepočítat"], ["date", "výkres razítko datum=…"], ["revision", "výkres revize A"], ["author", 'výkres razítko kreslil="…"'], ["tolerance", "výkres nepředepsané ISO 2768-mK"], ["edges", "výkres hrany ISO 13715 -0,3"]] as const) {
    const v = at(k);
    // firma si políčka volí sama: řekne se jen chybějící základní údaj, ostatní jsou v patičce nebo v technickém pásu
    if (v === null && own) ["mass", "tolerance", "edges"].includes(k) || lose("title", 2, tr("razítko nemá buňku „{0}“", fieldLabel(k)), `výkres vzhled-razítka políčko A1 údaj=${WORD[k] ?? k}`);
    else if (v === null) lose("title", 2, tr("razítko nemá buňku „{0}“", fieldLabel(k)), "výkres razítko šablona=iso7200");
    else if (!v || v === "—") lose("title", 3, tr("prázdná buňka razítka „{0}“", fieldLabel(k)), fix);
  }

  // --- detaily: kóta kratší než šířka vlastního čísla se šipkami (nahuštěná) v hlavním měřítku
  const main = scale ?? 1;
  const tight = lens.filter((d) => Math.abs(d.len / d.value - main) < 0.05 * main && d.len < 4.2 && !d.dia);
  if (tight.length) lose("details", 4 * tight.length, tr("nahuštěné kóty drobných prvků ({0}) patří do detailu ve větším měřítku", tight.map((d) => d.text).join(", ")), "výkres auto", "tight");

  // --- překryvy textů (z papíru) a přesná kontrola listu
  const B = p.texts.filter((t) => t.s.trim()).map((t) => ({ t, b: boxOf(t) }));
  let tt = 0;
  const pairs: string[] = [];
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (B[i].b[0] + 0.3 < B[j].b[2] - 0.3 && B[j].b[0] + 0.3 < B[i].b[2] - 0.3 && B[i].b[1] + 0.3 < B[j].b[3] - 0.3 && B[j].b[1] + 0.3 < B[i].b[3] - 0.3 && ++tt) pairs.push(`„${B[i].t.s.trim()}“ × „${B[j].t.s.trim()}“`);
  // MO28-63: počet je přesná kontrola listu (táž jako `overlaps=` a `výkres stav`); dvojice textů přes sebe, kterou ukáže jen
  // soubor, se hlásí zvlášť jménem
  const ov = x.overlaps ?? tt;
  if (ov) lose("overlaps", 4 * ov, tr("překryvy na listu: {0}", ov), "výkres auto", "overlap");
  else if (tt) lose("overlaps", 4 * tt, tr("texty přes sebe v souboru: {0}", pairs.slice(0, 3).join("; ")), "výkres auto");

  if (x.atFrame) lose("overlaps", 6, tr("kóty blíž než 4 mm k rámu listu: {0}", x.atFrame), "výkres auto", "frame");
  if (x.mismatch?.length) lose("overlaps", 12, tr("soubor neodpovídá listu: {0}", x.mismatch.slice(0, 3).join("; ")), "výkres ověřit výstup");

  // --- kótování
  if (x.missing) lose("dims", 3 * x.missing, tr("chybí {0} rozměrů dílu", x.missing), "výkres dokótovat");
  if (!dims.length && !x.assembly) lose("dims", 10, tr("list nemá délkové kóty"), "kótovat chytře");

  // --- dlouhý díl podélně (AU26-12); sestava se neotáčí, kreslí se v pracovní poloze (plan.ts planAssembly, MO28-62)
  const hv = (d: "h" | "v") => Math.max(0, ...dims.filter((q) => q.dir === d && !q.dia && Math.abs(q.len / q.value - main) < 0.05 * main).map((q) => q.value));
  if (hv("v") >= 1.4 * Math.max(hv("h"), x.wide ?? 0, 1e-6) && hv("h") > 0 && !x.assembly && !dims.some((d) => d.dia && d.value >= hv("v"))) lose("lying", 4, tr("dlouhý díl stojí – délka {0} je svisle", hv("v")), "výkres auto");

  // --- 3D náhled v menším měřítku s popisem (V26-03, AU26-12)
  const cap = T.filter((q) => /^\d+:\d+$/.test(q.s) && !(said ?? "").startsWith(q.s + " ") && q.t.size >= 2.8 && !(pl && q.t.y > pl.y - 25 && q.t.x > pl.x));
  if (!cap.length) lose("preview", x.assembly ? 2 : 4, tr("na listu není 3D náhled s měřítkem"), "výkres náhled auto");
  else if (saidS && cap.some((q) => scaleOf(q.s)! > saidS / 2 + 1e-6)) lose("preview", 3, tr("3D náhled není menší než pohledy ({0})", cap[0].s), "výkres náhled auto");

  // --- styl: písmo kót 3,5 mm (nejméně 2,5), popisy pohledů větší než kóty (ISO 3098)
  // tloušťky čar z PDF (ISO 128): tenká čára kóty nejvýš ~polovina tlusté čáry obrysu
  const W = p.lines.map((l) => lineWidthOf(l) ?? 0).filter((w) => w > 0);
  const thick = Math.max(0, ...[...new Set(W.map((w) => Math.round(w * 100) / 100))].filter((w) => w >= 0.35 && w <= 0.6 && W.filter((q) => Math.abs(q - w) < 0.006).length >= 2));
  const thin = [...new Set(W.map((w) => Math.round(w * 100) / 100))].filter((w) => w < 0.35);
  if (W.length && (!thick || !thin.length || Math.min(...thin) > 0.55 * thick)) lose("style", 2, tr("tloušťky čar nejsou 2 : 1 (tlustá {0}, tenká {1} mm)", thick || "—", thin.length ? Math.min(...thin) : "—"), "výkres auto");
  // sestava v řezu: sousední díly mají šrafy různého směru nebo rozteče (45° / 135°)
  if (x.assembly && sections.length && (x.hatchDirs ?? 0) > 1) {
    const dir = new Set(p.lines.filter((l) => l.length === 2 && Math.abs((lineWidthOf(l) ?? 0) - 0.18) < 0.03).map((l) => Math.round((Math.atan2(l[1][1] - l[0][1], l[1][0] - l[0][0]) * 180) / Math.PI + 180) % 180).filter((a) => a === 45 || a === 135));
    if (dir.size === 1) lose("style", 2, tr("šrafy všech dílů řezu mají stejný směr"), "výkres auto");
  }
  for (const f of normFinds(p, x.norm ?? {}, dims, at("material"), !!x.assembly)) lose(f.key ?? "norm", f.pts, f.text, f.fix);
  const small = p.texts.filter((t) => t.s.trim() && t.size < 1.7).length;
  if (small) lose("style", 2, tr("písmo menší než 1,8 mm: {0}×", small), "výkres auto");
  if (sections.concat(details).some((q) => q.t.size < 3.4)) lose("style", 2, tr("popis řezu nebo detailu je menší než 3,5 mm"), "výkres auto");

  return { total: Math.round(100 - losses.reduce((n, l) => n + l.pts, 0)), max: SCORE_MAX, losses, seen: { format: fmt?.[0] ?? "?", scale, dims: dims.length, overlaps: ov } };
}

/** řádky protokolu: součet, ztráty s příkazem opravy */
export function scoreLines(s: Score): string[] {
  const head = tr("{0} strojařskost listu (měřeno z PDF): {1}/100 · {2} · změřené měřítko {3} · změřeno kót {4}", s.total >= 95 ? "✓" : s.total >= 90 ? "·" : "!", s.total, s.seen.format, s.seen.scale ? (s.seen.scale >= 1 ? `${s.seen.scale}:1` : `1:${Math.round(100 / s.seen.scale) / 100}`) : "—", s.seen.dims);
  return [head, ...s.losses.sort((a, b) => b.pts - a.pts).map((l) => `  −${l.pts} ${NAME[l.key]()}: ${l.text} → ${l.fix}`)];
}
