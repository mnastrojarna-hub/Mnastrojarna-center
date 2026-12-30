/**
 * Vlna 24, kolo 3 – pravidla tolerancí výkresu pro agenty (R9, R10, R11) nad listem dílu. Čisté funkce bez jádra; volají je
 * všechna místa, kudy jde list agenta: vyhodnocení listu na konci běhu (engine/sheet-eval.ts), `výkres stav` a `výkres
 * kontrola kót` (drawing-agent.ts) a brána exportu `renderSheet(..., { agent })` (drawing-export.ts – `výkres export`, CLI
 * `--formats`, HTTP, `window.mcad.exportDrawing`). Člověk v GUI dostane stejná hlášení jako ⚠ (nástroj mu nic nezakazuje).
 *
 *  - **R9a** hlavička: obecné tolerance délek a úhlů (ISO 2768-1 / tabulka / DIN 7168 …), obecné geometrické tolerance
 *    (ISO 2768-2 H/K/L, volba ISO 22081), obecná drsnost (razítko kreslí „Ra … (√)“), hrany ISO 13715. Chybí u agenta →
 *    ✗ `drawing.title-tolerances-missing` a export se odmítne. Výchozí hodnoty nového listu jsou z Nastavení (settings.ts).
 *  - **R9b** kóta je volná (kryje ji hlavička), nebo má STRUKTUROVANOU toleranci (pole `tolerance`, cad/dim-tol.ts); tolerance
 *    jen v příponě / přepsaném textu = `drawing.dim-tol-unstructured` (agent ✗, člověk ⚠, soubor z disku ℹ).
 *  - **R9c** funkční prvky nesmí zůstat volné → `drawing.dim-untoleranced-functional`: ✗ u agenta tam, kde funkci určuje MODEL
 *    (funkční prvek / plocha označená `funkční`, kóta na listu bez tolerance); odhad z geometrie (rozteč a poloha skupiny děr
 *    ≥ 2 nebo závitových děr bez tolerance i bez polohové tolerance ⌖): ⚠, když mají díry uložení (kolíky, pouzdra – poloha
 *    je jistě funkční), jinak jen ℹ nápověda (průchozí / závitový vzor kryje obvykle ISO 2768). Odhad nesmí zastavit export.
 *  - **R10** číselná tolerance (±, úchylky, mezní rozměry) na lícovaném průměru (pásmo ≤ IT9) → ⚠ `drawing.fit-nonstandard`
 *    s nejbližším přednostním uložením ISO 286.
 *  - **R11** označení závitu na listu bez toleranční třídy ISO 965 → `drawing.thread-class-missing` (agent ✗, člověk ⚠).
 */
import { usedSketch } from "./w28profil/chosen";
import { whyText } from "./w26vykres/tol-why";
import { dimAffixes, dimTolDeviations, dimTolImplausible, dimTolOf, parseDimTol, type DimTol } from "./dim-tol";
import { fitDeviations, itValue, parseFit, FIT_MAX_SIZE } from "./drawing-fits";
import { annLabel, dimAnchorDir, dimValue, shortId } from "./drawing-marks";
import type { DrawingIssue } from "./drawing-issues";
import { annToSheet, type DrawingMeta, type DrawingResult } from "./drawing";
import { projQ, type DimCompleteResult } from "./dim-complete";
import { generalTolOf } from "./title-block";
import { classInText, isThreadClass } from "./thread-spec";
import { cadLocale, tr } from "./i18n";
import { CodedError } from "./engine/codes";
import { keyForShaft } from "./library/tables";
import { hasQMark } from "./dim-source";
import type { CadDoc, DrawingAnnotation, DrawingDoc } from "./types";
import { noteBug } from "./w28hlaseni/quiet";

/* ───────────────────────── zadání tolerance příkazem (C8) ───────────────────────── */

const NONE_W = /^(?:ne|no|nein|none|keine|volná|volna|volný|volny|free|frei|zrušit|zrusit|clear|-|—)$/i;
const LIMITS_W = /^(?:mezní|mezni|limits?|grenzma(?:ß|ss)e?|grenzmass)\s+/i;
const DEV_W = /^(?:úchylky|uchylky|úchylka|uchylka|deviations?|abma(?:ß|ss)e?)\s+/i;
const NUMS = /[+\-−]?\s*\d+(?:[.,]\d+)?/g;
const num = (s: string) => Number(s.replace(/\s/g, "").replace("−", "-").replace(",", "."));

/**
 * Tolerance kóty ze zápisu příkazu / nabídky: uložení ISO 286 („H7“, „g6“, „H7/g6“), souměrná („±0,1“), úchylky („+0,1/-0,05“,
 * „úchylky +0,1 -0,05“), mezní rozměry („mezní 30,1 29,95“, „mezní 30,1/29,95“), „ne“ = volný rozměr (tol null). Nejasný
 * zápis = chyba s výčtem tvarů (žádná tichá oprava). Uložení musí být pro jmenovitý rozměr v ISO 286 definované.
 */
export function parseTolArg(s0: string, nominal: number): { tol: DimTol | null } {
  const s = s0.trim();
  if (NONE_W.test(s)) return { tol: null };
  const checked = (t: DimTol): { tol: DimTol } => {
    const why = dimTolImplausible(t, nominal);
    if (why) throw new Error(tr("tolerance „{0}“ ke kótě {1} mm nedává smysl: {2}", s0.trim(), fmt(nominal), why));
    return { tol: t };
  };
  const bad = () => new Error(tr("„{0}“ není tolerance kóty – zadejte uložení ISO 286 (H7, g6, H7/g6), souměrnou úchylku (±0,1), úchylky (+0,1/-0,05 nebo úchylky +0,1 -0,05), mezní rozměry (mezní 30,1 29,95) nebo „ne“ (volný rozměr podle hlavičky)", s0));
  if (LIMITS_W.test(s)) {
    const v = (s.replace(LIMITS_W, "").match(NUMS) ?? []).map(num);
    if (v.length !== 2 || !v.every((x) => Number.isFinite(x) && x > 0) || v[0] === v[1]) throw bad();
    return checked({ kind: "limits", max: Math.max(v[0], v[1]), min: Math.min(v[0], v[1]) });
  }
  const body = DEV_W.test(s) ? s.replace(DEV_W, "") : s;
  // jedna úchylka se znaménkem („-0,1“, „+0,05“): druhá je 0 (ISO 129-1 píše obě: 0/−0,1)
  const one = /^([+\-−])\s*(\d+(?:[.,]\d+)?)$/.exec(body);
  if (one) {
    const v = num(one[1] + one[2]);
    if (!v) throw bad();
    return checked({ kind: "dev", upper: Math.max(v, 0), lower: Math.min(v, 0) });
  }
  const t = parseDimTol(body);
  if (!t) {
    // „úchylky +0,1 0“ / „úchylky 0 -0,05“: dvě čísla, aspoň jedno se znaménkem
    const v = DEV_W.test(s) ? (body.match(NUMS) ?? []) : [];
    if (v.length === 2 && v.some((x) => /[+\-−]/.test(x))) {
      const a = num(v[0]);
      const b = num(v[1]);
      if (a === b) throw bad();
      return checked({ kind: "dev", upper: Math.max(a, b), lower: Math.min(a, b) });
    }
    throw bad();
  }
  if (t.kind === "fit") {
    const f = parseFit(t.code);
    if (!f) throw bad();
    if (!(nominal > 0 && nominal <= FIT_MAX_SIZE)) throw new Error(tr("uložení ISO 286 je definované do {0} mm – kóta {1} mm; zadejte úchylky nebo mezní rozměry", FIT_MAX_SIZE, fmt(nominal)));
    for (const z of t.code.split("/")) if (!fitDeviations(nominal, z)) throw new Error(tr("pole {0} není pro rozměr {1} mm v ISO 286 definováno (tabulky do 500 mm)", z, fmt(nominal)));
  }
  if (t.kind === "sym" && !(t.v > 0)) throw bad();
  // vlna 24, kolo 4 (R9 / R10): zjevně nesmyslná tolerance (±999 na Ø30 – dolní mezní rozměr záporný) se odmítne už tady
  return checked(t);
}

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString(cadLocale(), { maximumFractionDigits: 3, useGrouping: false });

/* ───────────────────────── R9a – hlavička ───────────────────────── */

export type TitleTolKey = "lin" | "geo" | "roughness" | "edges";

/** Co v hlavičce listu dílu chybí (R9a): obecné tolerance délek a úhlů, geometrie, obecná drsnost, hrany. */
export function titleTolMissing(meta: Partial<DrawingMeta>): TitleTolKey[] {
  const out: TitleTolKey[] = [];
  const g = generalTolOf({ tolerance: meta.tolerance, tolTable: meta.tolTable });
  const text = (meta.tolerance ?? "").trim();
  // délky a úhly: ISO 2768-1 třída; tabulka podle desetinných míst jen s tolerancí úhlů; jiný text s 2768 / DIN 7168 / ±
  const lin = !!g && (g.kind === "iso2768" || (g.kind === "decimals" ? !!meta.angleTol?.trim() : /2768\s*[-–]?\s*(?:1\s*[-–]?\s*)?(?:[fmcv]\b|[fmcv][HKL]\b|mittel|medium|st[řr]edn|fein|fine|jemn|grob|coarse|hrub)|DIN\s*7168|±\s*\d/i.test(text)));
  // vlastní text „±…“ (vlna 24, kolo 4 – OPP1-5): obecná tolerance délek I úhlů s věrohodnou hodnotou – ±999 nebo jen délky nestačí
  if (!lin || titleTolPmProblem(meta)) out.push("lin");
  // geometrie: ISO 2768-2 třída H/K/L (v „ISO 2768-mK“), nebo ISO 22081
  const gt = (meta.geoTol ?? "").trim();
  const geo = (g?.kind === "iso2768" && !!g.geo) || /2768\s*[-–]?\s*(?:2\s*[-–]?\s*)?[fmcv]?\s*[HKL]\b|22081/.test(text) || /2768\s*[-–]?\s*2\s*[-–]?\s*[HKL]\b|22081|^[HKL]$/i.test(gt);
  if (!geo) out.push("geo");
  if (!meta.roughness?.trim()) out.push("roughness");
  if (!meta.edges?.trim()) out.push("edges");
  return out;
}

/** největší obecná tolerance délky v ISO 2768-1 (třída v, 2000–4000 mm) – věrohodná horní mez vlastního „±…“ v hlavičce */
const TITLE_PM_MAX = 8;
/**
 * Vlastní text obecné tolerance „±…“ v hlavičce (ne třída ISO 2768 / DIN 7168): proč nestačí – hodnota délek mimo 0 … ±8 mm
 * (nejhrubší ISO 2768-1), nebo chybí tolerance úhlů (pole úhly= nebo „±0°30′“ v textu). null = v pořádku / jiný zápis.
 */
export function titleTolPmProblem(meta: Partial<DrawingMeta>): string | null {
  const text = (meta.tolerance ?? "").trim();
  if (!/±\s*\d/.test(text) || /2768|DIN\s*7168/i.test(text)) return null;
  const g = generalTolOf({ tolerance: meta.tolerance, tolTable: meta.tolTable });
  if (g && g.kind !== "text") return null;
  const lens = [...text.matchAll(/±\s*(\d+(?:[.,]\d+)?)(?!\s*[°′'"″\d.,])/g)].map((m) => Number(m[1].replace(",", ".")));
  const bad = lens.filter((v) => !(v > 0 && v <= TITLE_PM_MAX));
  if (bad.length) return tr("obecná tolerance ±{0} mm není věrohodná (nejhrubší ISO 2768-1 je ±{1} mm)", bad.map((v) => fmt(v)).join(", ±"), TITLE_PM_MAX);
  const ang = !!meta.angleTol?.trim() || /±\s*\d+(?:[.,]\d+)?\s*[°′']/.test(text);
  if (!ang) return tr("obecná tolerance úhlů chybí (výkres razítko úhly=\"±0°30′\")");
  return null;
}

const TITLE_LABEL: Record<TitleTolKey, () => string> = {
  lin: () => tr("obecné tolerance délek a úhlů (ISO 2768-1)"),
  geo: () => tr("obecné geometrické tolerance (ISO 2768-2 H/K/L nebo ISO 22081)"),
  roughness: () => tr("obecná drsnost"),
  edges: () => tr("stav hran (ISO 13715)"),
};
const TITLE_CMD: Record<TitleTolKey, string> = { lin: "výkres nepředepsané ISO 2768-mK", geo: "výkres nepředepsané ISO 2768-mK", roughness: "výkres drsnost Ra 3,2", edges: "výkres hrany ISO 13715 -0,3" };

/* ───────────────────────── R10 – přednostní uložení ───────────────────────── */

/** přednostní uložení ISO 286 (R10): díry a hřídele */
export const PREFERRED_HOLE = ["H7", "H8", "H11", "G7", "F8", "D10", "K7", "N7", "P7"];
// Q26-14c: m6 je pole předepsané výrobkovou normou kolíků (ISO 2338, ISO 8734) a uložení H7/m6 je běžná dílenská praxe –
// kolík s m6 nesmí dostat ⚠ „nepřednostní“ (v přísném režimu STOP) a číselné úchylky m6 se nesmějí „opravovat“ na k6 / n6
export const PREFERRED_SHAFT = ["f7", "g6", "h6", "h7", "h9", "h11", "k6", "m6", "n6", "p6", "s6"];
/** přednostní pole drážek pro pero (šířka drážky – ISO 286 / DIN 6885) */
export const PREFERRED_KEYWAY = ["P9", "N9", "JS9", "D10"];

/**
 * Nejbližší přednostní pole k mezním úchylkám [mm] jmenovitého rozměru: nejdřív stupeň IT nejbližší šířce pásma, pak
 * u souměrné ± soustava jednotné díry / hřídele (H, h – doporučení ISO 286) a pak poloha pásma, u úchylek a mezních
 * rozměrů poloha pásma (součet odchylek mezních úchylek) a pak soustava.
 * ±0,01 na Ø40 (pásmo 20 µm) → díra H7, hřídel h6.
 */
export function nearestPreferredFit(nominal: number, dev: { upper: number; lower: number }, side?: "hole" | "shaft"): { code: string; upper: number; lower: number } | null {
  const list = side === "hole" ? PREFERRED_HOLE : side === "shaft" ? PREFERRED_SHAFT : [...PREFERRED_HOLE, ...PREFERRED_SHAFT];
  const band = (dev.upper - dev.lower) * 1000;
  const sym = Math.abs(dev.upper + dev.lower) < 1e-9;
  let grade = 0;
  for (let g = 1; g <= 18; g++) if (!grade || Math.abs(itValue(nominal, g) - band) < Math.abs(itValue(nominal, grade) - band) - 1e-9) grade = g;
  let best: { code: string; upper: number; lower: number; k: [number, number, number] } | null = null;
  const less = (a: [number, number, number], b: [number, number, number]) => a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2] - 1e-12;
  for (const code of list) {
    const z = fitDeviations(nominal, code);
    const f = parseFit(code);
    const zone = f?.hole ?? f?.shaft;
    if (!z || !zone) continue;
    const u = z.upper / 1000;
    const l = z.lower / 1000;
    const basis = /^[Hh]$/.test(zone.letter) ? 0 : 1;
    const pos = Math.abs(u - dev.upper) + Math.abs(l - dev.lower);
    // souměrná ± o poloze pásma nic neříká → soustava jednotné díry / hřídele; úchylky a mezní rozměry polohu určují
    const k: [number, number, number] = sym ? [Math.abs(zone.grade - grade), basis, pos] : [Math.abs(zone.grade - grade), pos, basis];
    if (!best || less(k, best.k)) best = { code, upper: u, lower: l, k };
  }
  return best ? { code: best.code, upper: best.upper, lower: best.lower } : null;
}

/** lícovaný průměr: číselná tolerance s pásmem do IT9 (hrubší pásmo = volná / obecná míra, uložení se nedoporučuje) */
function fitQuality(nominal: number, dev: { upper: number; lower: number }): boolean {
  if (!(nominal > 0 && nominal <= FIT_MAX_SIZE)) return false;
  return dev.upper - dev.lower <= itValue(nominal, 9) / 1000 + 1e-9;
}

/* ───────────────────────── audit listu ───────────────────────── */

export type TolRuleCode = "drawing.title-tolerances-missing" | "drawing.dim-tol-unstructured" | "drawing.dim-untoleranced-functional" | "drawing.fit-nonstandard" | "drawing.thread-class-missing";
export type TolRuleIssue = DrawingIssue & { code: TolRuleCode; kind: "tol-rule" };

/** list dílu, na který pravidla tolerancí platí (sestava, 2D výkres a list jen s kusovníkem ne) */
export function tolRulesApply(doc: Pick<CadDoc, "kind" | "features">, s: Pick<DrawingDoc, "options"> | undefined): boolean {
  if (doc.kind === "assembly" || doc.kind === "draft" || !doc.features.length) return false;
  return !(s?.options as { bomOnly?: boolean } | undefined)?.bomOnly;
}

/** popis závitu v textu bez toleranční třídy („M8“, „M18×1,5 hl. 12“) – null = text není označení závitu nebo třídu má */
const THREAD_RE = /(?:^|[\s(])(M\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?)(?!\s*-\s*[3-9][A-Za-z])(?![\d.,×x])/;

/**
 * Pravidla R9–R11 nad listem. `who` = původ listu (agent / user / loaded; chybí = agent). `dc` = výsledek kontroly kót
 * (položky, tolerance funkčních prvků); null = kontrola neproběhla (R9c se pak nehlásí).
 */
export function tolRuleIssues(
  doc: Pick<CadDoc, "kind" | "features">,
  s: Pick<DrawingDoc, "id" | "options" | "meta" | "by"> | undefined,
  res: Pick<DrawingResult, "views" | "texts"> & { brep?: DrawingResult["brep"] },
  anns: readonly DrawingAnnotation[],
  dc: DimCompleteResult | null,
  o: { agent?: boolean; sheetName?: string } = {},
): TolRuleIssue[] {
  if (!tolRulesApply(doc, s)) return [];
  const agent = o.agent ?? (!s || s.by === "agent");
  const loaded = s?.by === "loaded";
  const hard = agent ? "error" : loaded ? "note" : "warn";
  const out: TolRuleIssue[] = [];
  const data = (x: Record<string, unknown>) => ({ ...x, ...(o.sheetName ? { sheetName: o.sheetName } : {}), agent });
  const base = { kind: "tol-rule" as const, ...(s?.id ? { sheetId: s.id } : {}) };
  const views = res.views;
  const meta = (s?.meta ?? {}) as Partial<DrawingMeta>;

  // R9a – hlavička (+ C5: volná značka drsnosti obecnou drsnost v hlavičce nenahrazuje)
  const miss = titleTolMissing(meta);
  if (miss.length) {
    const marks = anns.filter((a): a is Extract<DrawingAnnotation, { type: "roughness" }> => a.type === "roughness");
    const c5 = miss.includes("roughness") && marks.length ? tr(" · značka drsnosti {0} na listu obecnou drsnost nenahrazuje – obecná drsnost patří do hlavičky (kreslí se „Ra … (√)“): výkres drsnost {1}", marks.map((m) => m.ra).join(", "), marks[0].ra) : "";
    // tabulka podle desetinných míst nemá třídu geometrie → samostatné pole razítka geometrie=; bez úhlů → úhly=
    const dec = generalTolOf({ tolerance: meta.tolerance, tolTable: meta.tolTable })?.kind === "decimals";
    const cmds = [...new Set(miss.map((k) => (dec && k === "geo" ? 'výkres razítko geometrie="ISO 2768-2 K"' : dec && k === "lin" ? 'výkres razítko úhly="±0°30′"' : TITLE_CMD[k])))].join("; ");
    const pm = miss.includes("lin") ? titleTolPmProblem(meta) : null;
    out.push({ ...base, level: agent ? "error" : loaded ? "note" : "warn", code: "drawing.title-tolerances-missing", text: tr("hlavička bez {0} (R9) – doplňte: {1}", miss.map((k) => TITLE_LABEL[k]()).join(", "), cmds) + (pm ? ` · ${pm}` : "") + c5, data: data({ missing: miss }) });
  }

  const dims = anns.map((a, i) => ({ a, i })).filter((x): x is { a: Extract<DrawingAnnotation, { type: "dim" }>; i: number } => x.a.type === "dim");
  // R9b – tolerance jen textem: celá přípona / text jako tolerance, nebo tolerance kdekoli v doplňku kóty („ ±0,1 mm“, „-0,1“,
  // „<> ±0,1 mm“ – vlna 24, kolo 4: dřív stačilo připsat jednotku nebo vynechat mezeru a pravidlo nic nenašlo)
  const aux = (a: DrawingAnnotation) => a.type === "dim" && (a.prefix ?? "").trimStart().startsWith("(");
  const textTol = dims.filter(({ a }) => !aux(a) && ((a.prefix !== "M" && (() => {
    const t = dimTolOf(a);
    return !!t && t.src !== "field";
  })()) || dimAffixes(a).tol.length > 0));
  if (textTol.length)
    out.push({ ...base, level: hard, code: "drawing.dim-tol-unstructured", text: tr("tolerance jen jako text kóty (R9b, R13) – na výkrese se nepočítá: {0}; zadejte ji jako údaj kóty: výkres tolerance {1} …", textTol.map(({ a, i }) => `${shortId(i, anns)} ${annLabel(views, a)}`).join(", "), shortId(textTol[0].i, anns)), data: data({ anns: textTol.map(({ a }) => a.id) }) });
  // R9b / R10 – strukturovaná tolerance musí dávat smysl (JSON dokumentu ji nese bez příkazu výkres tolerance): ± > 0,
  // horní úchylka > dolní, max > min, pole ISO 286 pro rozměr definované, dolní mezní rozměr kladný, pásmo ne zjevně nesmyslné
  const badTol = dims.flatMap(({ a, i }) => {
    if (!a.tolerance) return [];
    const why = dimTolImplausible(a.tolerance, a.kind === "angle" ? 0 : dimValue(views, a));
    return why ? [`${shortId(i, anns)} ${annLabel(views, a)} – ${why}`] : [];
  });
  if (badTol.length) out.push({ ...base, level: hard, code: "drawing.dim-tol-unstructured", text: tr("neplatná tolerance kóty (R9b, R10): {0} – zadejte ji znovu: výkres tolerance <kóta> H7 / ±0,1 / úchylky +0,1 -0,05 / mezní 20,1 19,95", badTol.join("; ")), data: data({ invalid: badTol }) });

  // R10 – kód uložení (vlna 24, kolo 4 – OPP1-7): pole díry (velké písmeno) na vnějším průměru čepu / pole hřídele (malé)
  // na díře = ✗ záměna (strana z geometrie tělesa: válec Ø vnější / vnitřní); nepřednostní pole = ⚠ s nejbližším přednostním
  const sideOf = (nominal: number): "hole" | "shaft" | null => {
    const cs = (res.brep?.cyls ?? []).filter((c) => Math.abs(2 * c.r - nominal) < 1e-3);
    if (!cs.length) return null;
    return cs.every((c) => c.ext) ? "shaft" : cs.every((c) => !c.ext) ? "hole" : null;
  };
  // MO28: popis „Ø80“ s odkazem nese i vnější průměr (krk mezi dvěma přírubami) a roztečnou kružnici – strana z tělesa;
  // díra jen tam, kde těleso válce nezná (dřív natvrdo díra a správné h6 / k6 na hřídeli zastavilo export listu)
  const calloutSide = (nominal: number): "hole" | "shaft" | null => (res.brep?.cyls?.length ? sideOf(nominal) : "hole");
  // R10 – číselná tolerance na lícovaném průměru
  const keyItems = keywayFunctional(doc, res);
  for (const { a, i } of dims) {
    if (a.prefix === "M" || a.prefix === "(" || a.kind === "angle") continue;
    const dia = a.kind === "diameter" || /^(?:\d+×\s*)?Ø/.test(a.prefix ?? "");
    if (!dia) continue;
    const t = dimTolOf(a);
    if (!t || t.tol.kind === "fit") continue;
    const nominal = dimValue(views, a);
    const dev = dimTolDeviations(t.tol, nominal);
    if (!dev) continue;
    // vlna 24, kolo 6 (VER4-vr-OPP1-6): hrubá tolerance na průměru, který je lícovaný z geometrie (čep / díra s drážkou pro
    // pero) – pásmo širší než IT9 uložení nedá; dřív R10 hlídal jen příliš úzkou číselnou toleranci
    if (!fitQuality(nominal, dev)) {
      const key = keyItems.find((k) => k.dia && Math.abs(k.value - nominal) < 1e-3);
      if (key && nominal <= FIT_MAX_SIZE) {
        const side = sideOf(nominal) ?? "shaft";
        out.push({ ...base, level: "warn", code: "drawing.fit-nonstandard", text: tr("{0} {1}: hrubá tolerance na lícovaném průměru (R10) – {2} s pásmem {3} mm je širší než IT9 ({4} mm), uložení náboje / pera nedá; použijte uložení ISO 286: výkres tolerance {0} {5}", shortId(i, anns), annLabel(views, a), key.label, fmt(dev.upper - dev.lower), fmt(itValue(nominal, 9) / 1000), side === "hole" ? "H7" : "k6"), data: data({ ann: a.id, nominal, coarse: true, suggest: side === "hole" ? "H7" : "k6" }) });
      }
      continue;
    }
    // díra nebo hřídel kóta průměru neříká – nápověda nabídne obojí (soustava jednotné díry první)
    const best = nearestPreferredFit(nominal, dev, "hole");
    const shaft = nearestPreferredFit(nominal, dev, "shaft");
    if (!best || !shaft) continue;
    out.push({ ...base, level: "warn", code: "drawing.fit-nonstandard", text: tr("{0} {1}: číselná tolerance na lícovaném průměru (R10) – použijte přednostní uložení ISO 286, nejbližší díra {2} ({3}/{4}), hřídel {5} ({6}/{7}): výkres tolerance {0} {2}", shortId(i, anns), annLabel(views, a), best.code, sgn(best.upper), sgn(best.lower), shaft.code, sgn(shaft.upper), sgn(shaft.lower)), data: data({ ann: a.id, nominal, suggest: best.code, suggestShaft: shaft.code }) });
  }

  const fitCheck = (label: string, id: string, code: string, nominal: number, side: "hole" | "shaft" | null, i: number) => {
    if (code.includes("/")) return;
    const f = parseFit(code);
    const zone = f?.hole ?? f?.shaft;
    if (!f || !zone) return;
    const isHole = !!f.hole;
    if (side && (side === "hole") !== isHole) {
      out.push({ ...base, level: hard, code: "drawing.fit-nonstandard", text: tr("{0} {1}: pole {2} je pole {3}, kóta je {4} (R10 – záměna díra / hřídel: díra velké písmeno H7, hřídel malé h6) – opravte: výkres tolerance {0} {5}", shortId(i, anns), label, code, isHole ? tr("díry") : tr("hřídele"), side === "hole" ? tr("díra") : tr("hřídel (vnější průměr)"), side === "hole" ? "H7" : "h6"), data: data({ ann: id, nominal, code, side }) });
      return;
    }
    const pref = isHole ? PREFERRED_HOLE : PREFERRED_SHAFT;
    if (pref.includes(code)) return;
    const dev = fitDeviations(nominal, code);
    const best = dev ? nearestPreferredFit(nominal, { upper: dev.upper / 1000, lower: dev.lower / 1000 }, isHole ? "hole" : "shaft") : null;
    out.push({ ...base, level: "warn", code: "drawing.fit-nonstandard", text: tr("{0} {1}: {2} není přednostní uložení ISO 286 (R10: díry {3}; hřídele {4}){5}", shortId(i, anns), label, code, PREFERRED_HOLE.join(", "), PREFERRED_SHAFT.join(", "), best ? tr(" – nejbližší {0}: výkres tolerance {1} {0}", best.code, shortId(i, anns)) : ""), data: data({ ann: id, nominal, code, ...(best ? { suggest: best.code } : {}) }) });
  };
  for (const { a, i } of dims) {
    if (a.prefix === "M" || a.kind === "angle") continue;
    const dia = a.kind === "diameter" || /^(?:\d+×\s*)?Ø/.test(a.prefix ?? "");
    if (!dia) continue;
    const t = dimTolOf(a);
    if (!t || t.tol.kind !== "fit") continue;
    const nominal = dimValue(views, a);
    fitCheck(annLabel(views, a), a.id, t.tol.code, nominal, sideOf(nominal), i);
  }
  anns.forEach((a, i) => {
    if (a.type !== "callout" || !a.tol?.trim()) return;
    const m = /^(?:\d+×\s*)?Ø\s*(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "");
    const t = m ? parseDimTol(a.tol) : null;
    if (!m || !t || t.kind !== "fit") return;
    fitCheck(`${a.lines[0]} ${a.tol}`, a.id, t.code, Number(m[1].replace(",", ".")), calloutSide(Number(m[1].replace(",", "."))), i);
  });

  // R10 i u popisu díry („Ø10 skrz“ s tolerancí popisu)
  anns.forEach((a, i) => {
    if (a.type !== "callout" || !a.tol?.trim()) return;
    const m = /^(?:\d+×\s*)?Ø\s*(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "");
    if (!m) return;
    const t = parseDimTol(a.tol);
    if (!t || t.kind === "fit") return;
    const nominal = Number(m[1].replace(",", "."));
    const dev = dimTolDeviations(t, nominal);
    if (!dev || !fitQuality(nominal, dev)) return;
    const best = nearestPreferredFit(nominal, dev, calloutSide(nominal) ?? "hole");
    if (!best) return;
    out.push({ ...base, level: "warn", code: "drawing.fit-nonstandard", text: tr("{0} {1}: číselná tolerance na lícovaném průměru (R10) – použijte přednostní uložení ISO 286, nejbližší {2} ({3}/{4}): výkres tolerance {0} {2}", shortId(i, anns), `${a.lines[0]} ${a.tol}`, best.code, sgn(best.upper), sgn(best.lower)), data: data({ ann: a.id, nominal, suggest: best.code }) });
  });

  // N22-06 (vlna 26): doložená výjimka u kóty – ⚠ číselné / nepřednostní tolerance se změní v ℹ s důvodem (záměna díra / hřídel ✗ platí dál)
  for (const r of out) {
    if (r.code !== "drawing.fit-nonstandard" || r.level !== "warn") continue;
    const a = anns.find((x) => x.id === (r.data as { ann?: string } | undefined)?.ann);
    if (!a?.tolWhy) continue;
    r.level = "note";
    r.text = `${shortId(anns.indexOf(a), anns)} ${a.type === "dim" ? annLabel(views, a) : a.type === "callout" ? `${a.lines[0]} ${a.tol ?? ""}` : ""}: ${whyText(a.tolWhy)}`;
  }

  // R11 – závit bez toleranční třídy (kóty se závitem, popisy, texty listu)
  const noClass: string[] = [];
  for (const { a, i } of dims) if (a.prefix === "M" && a.text == null && !classInText(a.suffix ?? "")) noClass.push(`${shortId(i, anns)} ${annLabel(views, a)}`);
  anns.forEach((a, i) => {
    const lines = a.type === "callout" ? a.lines : a.type === "dim" && a.text != null ? [a.text] : a.type === "text" ? [a.text] : [];
    for (const l of lines) {
      const m = THREAD_RE.exec(l);
      if (m) noClass.push(`${shortId(i, anns)} „${m[1]}“`);
    }
  });
  for (const t of res.texts ?? []) {
    if ((t as { layer?: string }).layer !== "dim") continue;
    const m = THREAD_RE.exec((t as { s: string }).s);
    if (m) noClass.push(`„${m[1]}“`);
  }
  // R11 (vlna 24, kolo 4 – OPP1-8): třída v označení, která není třídou ISO 965 („M8-9Z“, „M20-7Q“) – stejně jako bez třídy
  const badClass: string[] = [];
  const clsCheck = (txt: string, where: string) => {
    for (const m of txt.matchAll(/M\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?\s*-\s*([0-9][A-Za-z](?:[0-9][A-Za-z])?)\b/g)) if (!isThreadClass(m[1])) badClass.push(`${where} „${m[0].replace(/\s+/g, "")}“`);
  };
  for (const { a, i } of dims) if (a.prefix === "M") clsCheck(`M${dimValue(views, a)}${a.suffix ?? ""}`, shortId(i, anns));
  anns.forEach((a, i) => {
    const lines = a.type === "callout" ? a.lines : a.type === "dim" && a.text != null ? [a.text] : a.type === "text" ? [a.text] : [];
    for (const l of lines) clsCheck(l, shortId(i, anns));
  });
  if (badClass.length)
    out.push({ ...base, level: agent ? "error" : loaded ? "note" : "warn", code: "drawing.thread-class-missing", text: tr("neplatná toleranční třída závitu ISO 965 (R11): {0} – vnitřní 4H…8H / 5G…7G, vnější 4h…8h / 4g…8g / 6e / 6f (výchozí 6H / 6g): výkres tolerance <kóta> 6H", [...new Set(badClass)].join(", ")), data: data({ invalid: [...new Set(badClass)] }) });
  if (noClass.length)
    out.push({ ...base, level: agent ? "error" : loaded ? "note" : "warn", code: "drawing.thread-class-missing", text: tr("závit bez toleranční třídy ISO 965 (R11): {0} – doplňte třídu (výchozí 6H vnitřní, 6g vnější; u jemného stoupání i stoupání M20×1,5-6g): výkres tolerance <kóta> 6H", [...new Set(noClass)].join(", ")), data: data({ items: [...new Set(noClass)] }) });

  // R9c – funkční prvky bez tolerance
  if (dc) {
    // a) funkci určuje model: funkční prvek / plocha s kótou na listu bez tolerance (chybějící kótu hlásí R8)
    const fun = dc.tol.missing.filter((q) => q.status !== "missing" && q.tolState === "missing");
    if (fun.length && agent) out.push({ ...base, level: "error", code: "drawing.dim-untoleranced-functional", text: tr("funkční prvky z modelu bez tolerance (R9c): {0} – zadejte uložení / úchylky: výkres tolerance <kóta> H7", fun.map((q) => q.label).join("; ")), data: data({ items: fun.map((q) => q.id), from: "model" }) });
    // b) odhad z geometrie: rozteč / poloha skupiny děr (≥ 2 díry, nebo závitové) bez tolerance i bez polohové tolerance ⌖.
    // Rámeček ⌖ platí jen pro SKUPINU, ke které je připojený (vlna 24, kolo 6 – R4O1-8: dřív jeden rámeček kdekoli na listu
    // vypnul kontrolu všech skupin); tolerance kóty polohy se počítá jen skutečná (údaj kóty / zápis tolerance – ne „ TYP“)
    const isTol = (t: string) => !!t.trim() && !!parseDimTol(t.trim());
    const framed = posFramedAnns(res.views, anns);
    const groups = new Map<string, { label: string; tol: boolean; fitted: boolean; tapped: boolean; pending?: boolean; ann?: string }>();
    for (const q of dc.items) {
      if (q.kind !== "pos" || !q.id.startsWith("holepos:") || q.status !== "ok" || !q.featureId) continue;
      const sz = dc.items.find((x) => x.kind === "size" && x.featureId === q.featureId && x.holes);
      const f = doc.features.find((x) => x.id === q.featureId);
      const tapped = f?.type === "hole" && !!f.thread;
      if (!((sz?.holes?.n ?? 1) >= 2 || tapped)) continue;
      // díry s uložením (kolíky, pouzdra) = poloha jistě funkční → ⚠; závitové a průchozí vzory (šrouby) → ℹ nápověda: šroub má
      // v průchozí díře vůli (M8 v Ø9: ±0,5), kterou obecná tolerance ISO 2768-m (±0,3 do 120 mm) obvykle kryje (R4O1-9)
      const fitted = (sz?.tols ?? []).some(isTol);
      const g = groups.get(q.featureId) ?? { label: sz?.label ?? q.source, tol: false, fitted, tapped };
      g.ann ??= (sz?.anns ?? []).find((id) => anns.some((y) => y.id === id && (y.type === "callout" || y.type === "dim")));
      if ((q.tols ?? []).some(isTol)) g.tol = true;
      // polohová tolerance ⌖ připojená ke kótě / popisu této skupiny (velikost i poloha) nebo odkazem přímo na její díru
      const own = dc.items.filter((x) => x.featureId === q.featureId && (x.id.startsWith("holepos:") || x.holes));
      if (own.some((x) => (x.anns ?? []).some((id) => framed.anns.has(id))) || (sz?.holes && framed.at.some((p) => onHoleOf(res.views, p, sz.holes!)))) g.tol = true;
      // vlna 25 kolo 4 (T04): kóta polohy / popis skupiny označený „?“ (R23 – tolerance polohy dodá zákazník) = K POTVRZENÍ, ne ⚠
      if (own.some((x) => (x.anns ?? []).some((id) => { const a = anns.find((y) => y.id === id); return !!a && hasQMark(a); }))) g.pending = true;
      groups.set(q.featureId, g);
    }
    const bare = [...groups.values()].filter((g) => !g.tol);
    if (bare.length) {
      // skupina s „?“ (R23) čeká na zákazníka – výkres je K POTVRZENÍ, varování už nic nepřidá (jen ℹ s připomínkou)
      const warn = bare.some((g) => g.fitted && !g.pending);
      const why = warn ? tr("díry s uložením (kolíky, pouzdra) – poloha je funkční, obecná tolerance nestačí") : bare.every((g) => g.pending) ? tr("tolerance polohy označena „?“ – dodá zákazník, výkres K POTVRZENÍ (R23)") : tr("u šroubů v průchozích dírách obecná tolerance obvykle stačí – ověřte, zda nejde o kolíky / lícované díry");
      // R23 (T04): hodnotu tolerance polohy, kterou zadání nedává, agent neodhaduje – zeptá se, nebo kótu polohy označí „?“
      const r23 = warn ? tr("; chybí-li tolerance polohy v zadání (R23): neodhaduj – zeptej se uživatele, nebo kótu polohy té skupiny označ „?“: kóta aN doplní zákazník (výkres pak K POTVRZENÍ)") : "";
      out.push({ ...base, level: warn ? "warn" : "note", code: "drawing.dim-untoleranced-functional", text: tr("rozteč / poloha děr se spojovací funkcí jen s obecnou tolerancí (R9c): {0} – zadejte toleranci polohy (výkres tolerance aN ±0,05) nebo polohovou toleranci ⌖ na kótě / popisu té skupiny (výkres značka tolerance poloha 0,1 na aN)", bare.map((g) => g.label).join("; ")) + r23 + ` (${why})`, data: data({ items: bare.map((g) => g.label), from: "geometry", ask: warn ? bare.filter((g) => g.fitted && !g.pending && g.ann).map((g) => shortId(anns.findIndex((y) => y.id === g.ann), anns)) : [] }) });
    }
  }
  // R9c (vlna 24, kolo 4 – OPP1-16) c) funkce zřejmá z geometrie: čep / díra s drážkou pro pero je lícovaná (uložení náboje,
  // pera) a šířka drážky pro pero má pole P9 / N9 / JS9 – bez tolerance ✗ u agenta, i když agent nic neoznačil `funkční`
  if (keyItems.length) {
    const dimTolAt = (v: number, dia: boolean) =>
      dims.filter(({ a }) => !aux(a) && a.prefix !== "M" && a.kind !== "angle" && Math.abs(dimValue(views, a) - v) < 1e-3 && (dia ? a.kind === "diameter" || /Ø/.test(a.prefix ?? "") : a.kind !== "diameter" && a.kind !== "radius" && !/Ø/.test(a.prefix ?? "")));
    const bare: string[] = [];
    for (const k of keyItems) {
      const ds = dimTolAt(k.value, k.dia);
      // lícovaný prvek: uložení ISO 286, nebo číselná tolerance s pásmem do IT9 – hrubá ±0,5 na Ø30 lícování nenahradí (VER4-vr-OPP1-6)
      const fits = (a: Extract<DrawingAnnotation, { type: "dim" }>) => {
        const t = dimTolOf(a);
        if (!t) return false;
        if (t.tol.kind === "fit") return true;
        const dev = dimTolDeviations(t.tol, k.value);
        return !!dev && dev.upper - dev.lower <= itValue(k.value, 9) / 1000 + 1e-9;
      };
      if (ds.some(({ a }) => fits(a))) continue;
      const coarse = ds.find(({ a }) => !!dimTolOf(a));
      if (coarse) {
        bare.push(tr("{0} ({1}) – tolerance {2} je pro lícovaný prvek hrubá (pásmo nad IT9)", k.label, shortId(coarse.i, anns), fmtTolOf(coarse.a)));
        continue;
      }
      // chybějící Ø hlásí R8; šířka drážky bývá jen „2× R“ – lineární kóta šířky s polem chybí
      if (k.dia && !ds.length) continue;
      bare.push(`${k.label}${ds.length ? ` (${ds.map(({ i }) => shortId(i, anns)).join(", ")})` : tr(" – kóta šířky na listu není")}`);
    }
    if (bare.length) out.push({ ...base, level: hard, code: "drawing.dim-untoleranced-functional", text: tr("funkční prvky drážky pro pero bez tolerance (R9c): {0} – čep / díru s perem lícujte (výkres tolerance Ø… k6 / H7), šířku drážky kótujte s polem P9 / N9 (hřídel) nebo JS9 / P9 (náboj): výkres kóta … a výkres tolerance aN P9", bare.join("; ")), data: data({ items: bare, from: "keyway" }) });
  }
  return out;
}

/**
 * Rámečky polohové tolerance ⌖ listu (R9c b, R4O1-8): k čemu jsou připojené – id kóty / popisu, na jejíž kotvu vede odkazová
 * čára rámečku (`výkres značka tolerance poloha … na aN`), a body odkazu v pohledu (`… v pohled horní x y` na díře).
 */
function posFramedAnns(views: DrawingResult["views"], anns: readonly DrawingAnnotation[]): { anns: Set<string>; at: { view: string; p: [number, number] }[] } {
  const ids = new Set<string>();
  const at: { view: string; p: [number, number] }[] = [];
  for (const g of anns) {
    if (g.type !== "gdt" || g.symbol !== "pos" || !g.leader) continue;
    if (g.view !== "sheet") at.push({ view: g.view, p: g.leader });
    const L = annToSheet(views, g.view, g.leader);
    let best: { id: string; d: number } | null = null;
    for (const a of anns) {
      if (a.type !== "dim" && a.type !== "callout") continue;
      let p: [number, number];
      try {
        p = dimAnchorDir(views, a).p;
      } catch (bug0) {
        noteBug(bug0, "drawing-tolrules.posFramedAnns");
        continue;
      }
      let d = Math.hypot(p[0] - L[0], p[1] - L[1]);
      // výkresy uložené před MO28 mají konec odkazu až 10 mm za policí popisu (dřívější odhad její délky)
      if (d >= 2 && a.type === "callout" && Math.abs(p[1] - L[1]) < 0.5 && d < 0.6 * 3.5 * Math.max(0, ...a.lines.map((l) => l.length))) d = 1.99;
      if (d < 2 && (!best || d < best.d)) best = { id: a.id, d };
    }
    if (best) ids.add(best.id);
  }
  return { anns: ids, at };
}

/** bod odkazu (souřadnice pohledu) leží na díře skupiny v pohledu podél její osy (kružnice / střed) */
function onHoleOf(views: DrawingResult["views"], x: { view: string; p: [number, number] }, h: NonNullable<DimCompleteResult["items"][number]["holes"]>): boolean {
  const cam = views.find((v) => v.key === x.view)?.cam;
  if (!cam || Math.abs(cam.d[0] * h.dir[0] + cam.d[1] * h.dir[1] + cam.d[2] * h.dir[2]) < 0.999) return false;
  return h.centers.some((c) => {
    const q = projQ(cam, c);
    return Math.hypot(q[0] - x.p[0], q[1] - x.p[1]) <= h.r + 0.5;
  });
}

/**
 * Prvky drážky pro pero zřejmé z modelu (R9c c – OPP1-16): díra kola s perem (`díra 20 pero` – Ø díry a šířka b podle
 * DIN 6885-1) a drážka z drážky skici odebraná na vnějším válci (čep – Ø válce a šířka drážky). `dia` = průměr.
 */
export function keywayFunctional(doc: Pick<CadDoc, "features">, res: { brep?: DrawingResult["brep"] }): { label: string; value: number; dia: boolean }[] {
  const out: { label: string; value: number; dia: boolean }[] = [];
  const add = (x: { label: string; value: number; dia: boolean }) => {
    if (!out.some((y) => y.dia === x.dia && Math.abs(y.value - x.value) < 1e-6)) out.push(x);
  };
  for (const f of doc.features) {
    if (f.suppressed) continue;
    if (f.type === "ext" && f.data && f.data.keyway === true && typeof f.data.bore === "number" && f.data.bore > 0) {
      const bore = f.data.bore;
      add({ label: tr("díra Ø{0} s drážkou pro pero ({1})", fmt(bore), f.name), value: bore, dia: true });
      add({ label: tr("šířka drážky pro pero {0} ({1})", fmt(keyForShaft(bore).b), f.name), value: keyForShaft(bore).b, dia: false });
    }
    if (f.type !== "extrude" || (f.mode !== "cut" && !(f as { cutTool?: boolean }).cutTool)) continue;
    const sk = usedSketch(doc.features, f);
    if (!sk || sk.plane.kind !== "base") continue;
    const n: [number, number, number] = sk.plane.name === "XY" ? [0, 0, 1] : sk.plane.name === "XZ" ? [0, 1, 0] : [1, 0, 0];
    const off = sk.plane.offset ?? 0;
    for (const e of sk.entities) {
      if (e.type !== "slot" || e.construction) continue;
      // středová přímka drážky leží na povrchové přímce vnějšího válce s osou v rovině skici (skica na tečné rovině čepu)
      const host = (res.brep?.cyls ?? []).find((c) => c.ext && Math.abs(c.dir[0] * n[0] + c.dir[1] * n[1] + c.dir[2] * n[2]) < 1e-6 && Math.abs(Math.abs(off - (c.p[0] * n[0] + c.p[1] * n[1] + c.p[2] * n[2])) - c.r) < 0.5 + 0.05 * c.r);
      if (!host) continue;
      add({ label: tr("čep Ø{0} s drážkou pro pero ({1})", fmt(2 * host.r), f.name), value: 2 * host.r, dia: true });
      add({ label: tr("šířka drážky pro pero {0} ({1})", fmt(e.width), f.name), value: e.width, dia: false });
    }
  }
  return out;
}

const fmtTolOf = (a: DrawingAnnotation): string => {
  const t = dimTolOf(a);
  return !t ? "" : t.tol.kind === "fit" ? t.tol.code : t.tol.kind === "sym" ? `±${fmt(t.tol.v)}` : t.tol.kind === "dev" ? `${sgn(t.tol.upper)}/${sgn(t.tol.lower)}` : `${fmt(t.tol.max)}/${fmt(t.tol.min)}`;
};
const sgn = (v: number) => (Math.abs(v) < 1e-9 ? "0" : `${v > 0 ? "+" : "−"}${fmt(Math.abs(v))}`);

/**
 * Brána exportu (R9a, R9b, R9c z modelu, R11 – všechny cesty agenta): první ✗ pravidel tolerancí odmítne export listu agenta.
 * List člověka / ze souboru z disku projde (⚠ ohlásí export).
 */
export function tolGate(s: Pick<DrawingDoc, "by"> | undefined, sheetName: string, issues: readonly TolRuleIssue[]): void {
  // list otevřený textovou cestou (původ „loaded“) je pro pravidla listu list agenta (OPP1-15) – stejně jako brána R8
  if (s && s.by && s.by !== "agent" && s.by !== "loaded") return;
  const e = issues.find((i) => i.level === "error");
  if (!e) return;
  throw new CodedError(e.code, [sheetName, tr("export odmítnut – {0}", e.text)], undefined, "error");
}

/** varování pravidel tolerancí pro export listu (⚠ / ℹ do protokolu exportu) */
export const tolExportWarnings = (issues: readonly TolRuleIssue[], meta?: Partial<DrawingMeta>): string[] => {
  // list zcela bez nepředepsaných tolerancí hlásí export už sám (generalTolWarnings) – R9a jen, když chybí i drsnost / hrany
  const none = !!meta && !generalTolOf({ tolerance: meta.tolerance, tolTable: meta.tolTable });
  const dup = (i: TolRuleIssue) => none && i.code === "drawing.title-tolerances-missing" && ((i.data as { missing?: string[] } | undefined)?.missing ?? []).every((k) => k === "lin" || k === "geo");
  return issues.filter((i) => i.level !== "note" && !dup(i)).map((i) => i.text);
};
