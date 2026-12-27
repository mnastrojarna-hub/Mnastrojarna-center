/**
 * Výstupy vůle a spojitosti kontroly kolizí pohybové studie (vlna 22, bod 6): souhrn studie, záznamy s kódem, strojová pole
 * řádku `= … motion …`, sloupce CSV, `pohyb krok N`, řádek „Pohyb:“ ve `stav`, `window.mncad.motion()` a úsečka vůle ve 3D.
 * Čisté funkce nad výsledkem studie (cad/motion-clearance.ts) – stejné v prohlížeči i v CLI.
 *
 * Zásada (owner, priorita 1): „žádný průnik v N polohách“ není „bez kolizí“ a nulový průnik není „nic nedře“. Každý souhrn kolizí
 * pohybu říká, JAK se kontrolovalo (diskrétně v polohách s největším posunem mezi nimi / spojitě i mezi polohami / částečně –
 * kde ne a proč); vůle s limitem se za splněnou vydává jen tehdy, když ji zjemnění potvrdilo i mezi polohami.
 */
import { oneStep } from "./w26m1/krok"; // jeden krok v jednotném čísle
import { fmtNum } from "./engine/protocol";
import { betweenSteps, fmtPt, leafLabel, nf, stepHasFault } from "./clash-report";
import { tr } from "./i18n";
import { clearanceOf, stepTravel, type ClearancePair, type SweepInfo } from "./motion-clearance";
import { MATE_LABEL } from "./mates";
import type { CadDoc, Mate, Placement, Vec3 } from "./types";
import { sweepCoverage } from "./w26pohyb/motion-open";

/** podíl v % – 100 jen při úplném pokrytí */
const pctText = (c: number) => `${nf(c >= 1 ? 100 : Math.min(99.9, Math.floor(c * 1000) / 10), 1)} %`;

/** výsledek studie, jak ho výstupy potřebují (MotionResult s rozšířením) */
type Res = { steps: readonly { i: number; t: number; motors: readonly number[]; place?: Record<string, Placement>; clashes?: readonly unknown[]; status?: "stopped" | "invalid" }[]; collisionsChecked: boolean };

export const invalidMotionSteps = (res: Res): number[] => res.steps.filter((step) => step.status === "invalid").map((step) => step.i);

export const motionCoverageWarning = (steps: readonly number[]): string => tr("kontrola pohybu je neúplná – neřešitelné kroky {0}", stepRanges(steps));

const mm = (v: number) => nf(v, v < 0.1 ? 4 : 3);
/** název komponenty nejvyšší úrovně / instance listu */
const compName = (doc: CadDoc, id: string) => leafLabel(doc, [id]);
const pairName = (doc: CadDoc, p: Pick<ClearancePair, "a" | "b">) => `„${compName(doc, p.a)}“ × „${compName(doc, p.b)}“`;
/** úseky kroků „0–10, 14“ */
export function stepRanges(list: readonly number[], max = 6): string {
  const xs = [...new Set(list)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < xs.length; ) {
    let j = i;
    while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
    out.push(i === j ? String(xs[i]) : `${xs[i]}–${xs[j]}`);
    i = j + 1;
  }
  return out.length > max ? `${out.slice(0, max).join(", ")} …` : out.join(", ");
}
/** poloha minima: „v kroku 12 (t = 0,6 s)“, „mezi kroky 17 a 18 (po přímé dráze)“, „mezi kroky 17 a 18 (poloha 17,5; t = …)“ */
function whereText(m: NonNullable<ClearancePair["min"]>): string {
  const t = nf(m.t, 3);
  // poloha minima na přímé dráze dohledaná (kolo 6): poloha, čas a motory pro panel, úsečku i protokol
  // poloha v úseku jen interpolovaná podílem dráhy (řešič ji nepotvrdil – nerovnoměrný posuv, bez řešiče): „přibližně“
  if (m.between && m.sweep && m.located && m.approxAt) return tr("mezi kroky {0} a {1} (po přímé dráze: přibližně poloha {2}, t = {3} s, motory {4} – interpolováno podílem dráhy)", m.between[0], m.between[1], nf(m.pos, 3), t, m.motors.map((v) => nf(v, 3)).join("; ") || "–");
  if (m.between && m.sweep && m.located) return tr("mezi kroky {0} a {1} (po přímé dráze: poloha {2}, t = {3} s, motory {4})", m.between[0], m.between[1], nf(m.pos, 3), t, m.motors.map((v) => nf(v, 3)).join("; ") || "–");
  if (m.between && m.sweep) return tr("mezi kroky {0} a {1} (po přímé dráze)", m.between[0], m.between[1]);
  if (m.between) return tr("mezi kroky {0} a {1} (zjemněno: poloha {2}, t = {3} s)", m.between[0], m.between[1], nf(m.pos, 3), t);
  return tr("v kroku {0} (t = {1} s)", Math.round(m.pos), t);
}

/* ───────────────────────── spojitost kontroly kolizí ───────────────────────── */

/** největší posun mezi sousedními polohami z kroků (výsledek bez údajů o spojitosti) */
function travelOf(res: Res): { d: number; turn: number } {
  let d = 0;
  let turn = 0;
  for (let i = 1; i < res.steps.length; i++) {
    const a = res.steps[i - 1].place;
    const b = res.steps[i].place;
    if (!a || !b) continue;
    const x = stepTravel(a, b);
    d = Math.max(d, x.d);
    turn = Math.max(turn, x.turn);
  }
  return { d, turn };
}

/** spojitost kontroly výsledku; výsledek bez údaje (dřívější, bez jádra) = diskrétně */
export function sweepOf(res: Res): SweepInfo {
  const s = clearanceOf(res as never).sweep;
  const invalid = invalidMotionSteps(res).length;
  if (s && invalid) return { ...s, invalid, mode: s.mode === "continuous" ? "partial" : s.mode };
  if (s) return s;
  const tv = travelOf(res);
  const checked = res.steps.filter((x) => x.status !== "invalid" && x.clashes !== undefined).length;
  const poses = invalid ? checked : checked || res.steps.length;
  return { mode: "discrete", poses, refined: 0, bounded: 0, swept: 0, contacts: 0, covered: 0, unproven: 0, unprovenContact: 0, unprovenAt: [], maxStep: tv.d, maxTurn: tv.turn, between: "none", ...(invalid ? { invalid } : {}) };
}

/** „posun mezi polohami až 5 mm / 10°“ */
function travelText(s: SweepInfo): string {
  const parts = [s.maxStep > 1e-9 ? `${mm(s.maxStep)} mm` : "", s.maxTurn > 1e-6 ? `${nf(s.maxTurn, 2)}°` : ""].filter(Boolean);
  return parts.length ? tr("posun mezi polohami až {0}", parts.join(" / ")) : tr("bez posunu mezi polohami");
}

/**
 * Jak se kolize v pohybu kontrolovaly (věta za „Kolize: …“): spojitě i mezi polohami / částečně (kde ne a proč) / diskrétně
 * v polohách s největším posunem mezi nimi a výslovně „mezi polohami nekontrolováno“.
 */
export function sweepLabel(res: Res): string {
  const g = (res as { group?: { n: number; out: number } }).group;
  return sweepText(res) + (g?.out ? tr(" – jen ve skupině {0} dílů, s {1} díly mimo skupinu nekontrolováno", g.n, g.out) : "");
}
function sweepText(res: Res): string {
  const s = sweepOf(res);
  if (s.invalid) return motionCoverageWarning(invalidMotionSteps(res));
  if (s.mode === "continuous") {
    const how = [s.bounded ? tr("mez posunu {0}", s.bounded) : "", s.swept ? tr("dráha posuvu {0}", s.swept) : "", s.covered ? tr("průnik už v poloze {0}", s.covered) : ""].filter(Boolean).join(", ");
    return tr("kontrolováno spojitě i mezi polohami ({0} poloh + {1} mezipoloh ze zjemnění{2})", s.poses, s.refined, how ? `; ${tr("úseky")}: ${how}` : "") + (s.between === "frames" ? tr(", mezi sousedními snímky přímou dráhou") : "");
  }
  if (s.mode === "partial") {
    const why = [
      s.unprovenContact ? tr("dotyk bez objemu v poloze {0}×", s.unprovenContact) : "",
      s.unproven - s.unprovenContact ? tr("mez zjemnění {0}×", s.unproven - s.unprovenContact) : "",
      s.budget ? tr("vyčerpán rozpočet zjemnění") : "",
      // w24r11: automatické zjemnění skončilo na časovém limitu
      s.limits?.time ? tr("časový limit zjemnění {0} s", s.limits.time) : "",
    ]
      .filter(Boolean)
      .join(", ");
    return tr("spojitě jen částečně: {0} poloh + {1} mezipoloh, mezi polohami nepotvrzeno v {2} úsecích (od kroku {3}; {4}) – tam jen v polohách", s.poses, s.refined, s.unproven, s.unprovenAt.join(", "), why) + tr(" · dokázáno {0} úseků", pctText(sweepCoverage(s)));
  }
  const why = s.why === "off" ? tr(" (spojitá kontrola vypnuta – pohyb kolize spojitě)") : s.why === "no-kernel" ? tr(" (jádro bez kontroly mezi polohami)") : "";
  return tr("kontrolováno jen v {0} polohách (diskrétně, {1}) – mezi polohami nekontrolováno{2}", s.poses, travelText(s), why);
}

/** strojová pole spojitosti na konec části kolizí řádku `= … motion …` */
export function sweepKv(res: Res): string[] {
  const s = sweepOf(res);
  const n = (v: number) => fmtNum(v, 3);
  const cov = s.unproven && s.open ? [`clash.coverage=${(Math.floor(sweepCoverage(s) * 1000) / 10).toFixed(1)}%`] : [];
  const g = (res as { group?: { n: number; out: number } }).group;
  return [`clash.mode=${s.mode}`, `clash.poses=${s.poses}`, `clash.refined=${s.refined}`, `clash.maxstep=${n(s.maxStep)}mm`, ...(s.unproven ? [`clash.unproven=${s.unproven}`] : []), ...cov, ...(s.invalid ? [`clash.invalid=${s.invalid}`] : []), ...(g?.out ? [`clash.group=${g.n}`, `clash.outside=${g.out}`] : [])];
}

/* ───────────────────────── sledovaná vůle ───────────────────────── */

/** dvojice pod limitem (nejmenší první) */
const belowPairs = (pairs: readonly ClearancePair[], limit: number | null) => (limit === null ? [] : pairs.filter((p) => p.min && p.min.d < limit));
/**
 * Klouzavý dotyk vedení (vlna 26, M26-06 bod 6): v režimu „pohyblivé“ je nulová vůle dvojice, kterou k sobě přímo drží vazba (čep
 * v díře na Souosost, deska na desce kontaktem), zadaná vazbou – není to nález o limitu, ale údaj o uložení. Vrací vazbu, jinak null.
 * Výslovně zadaná dvojice (`pohyb vůle "A" "B"`) se posuzuje vždy podle limitu.
 */
const GUIDE_TYPES = new Set(["mate", "concentric", "hinge", "slot", "width", "tangent", "cam", "coincident", "screw", "path"]);
export function guideMate(doc: Pick<CadDoc, "mates">, c: { moving: boolean }, p: ClearancePair): Mate | null {
  if (!c.moving || !p.min?.exact || p.min.d > 1e-4) return null;
  return (doc.mates ?? []).find((m) => !m.suppressed && (GUIDE_TYPES.has(m.type) || (m.type === "distance" && !m.value)) && ((m.a.compId === p.a && m.b.compId === p.b) || (m.a.compId === p.b && m.b.compId === p.a))) ?? null;
}
const mateName = (m: Mate) => m.name ?? tr(MATE_LABEL[m.type]);
/** úseky mezi kroky pod limitem: „17 a 18“, „17 a 18, 40 a 41“ */
const segText = (segs: readonly [number, number][]) => segs.map(([a, b]) => tr("{0} a {1}", a, b)).join(", ");

/** Řádky souhrnu studie o sledované vůli (prázdné, když se vůle nesledovala). */
export function clearanceSummaryLines(res: Res, doc: CadDoc): string[] {
  const c = clearanceOf(res as never).clearance;
  if (!c) return [];
  const invalid = invalidMotionSteps(res);
  const out = invalid.length ? [tr("Vůle nepotvrzena v neřešitelných krocích {0}", stepRanges(invalid))] : [];
  const L = c.limit;
  const refine = doc.motion?.clearance?.refine !== false;
  if (!c.pairs.length) {
    if (!c.poses && invalid.length) return out;
    out.push(c.moving ? tr("Vůle pohyblivých dílů: žádná dvojice blíž než {0} mm v kontrolovaných polohách ({1} poloh)", mm(c.reach ?? 0), c.poses) : tr("Vůle: dvojice nejde změřit (komponenta bez tělesa nebo skrytá)"));
    return out;
  }
  const shown = c.moving ? c.pairs.slice(0, 5) : c.pairs;
  if (c.moving) out.push(tr("Vůle pohyblivých dílů: dvojic blíž než {0} mm: {1}", mm(c.reach ?? 0), c.pairs.length));
  for (const p of shown) {
    if (!p.min) continue;
    const m = p.min;
    const val = m.exact ? `${mm(m.d)} mm` : tr("nejméně {0} mm (obálky)", mm(m.d));
    const place = m.p1 && m.p2 ? ` – ${tr("místo")} ${fmtPt(m.p1)} ↔ ${fmtPt(m.p2)}` : "";
    const of = p.series.filter((v) => v !== null && v !== undefined).length;
    let lim = "";
    if (L !== null) {
      // polohy kroků pod limitem a úseky MEZI kroky zvlášť (kolo 6: minimum mezi kroky 17 a 18 se nepočítá jako „krok 18“)
      const bb = p.belowBetween ?? [];
      const g = guideMate(doc, c, p);
      if (g) lim = tr(" · dotyk podle vazby „{0}“ (vedení, limit se nepoužije)", mateName(g));
      else if (m.d < L && p.below.length) lim = oneStep(tr(" · ⚠ pod limitem {0} mm v {1} z {2} poloh (kroky {3})", mm(L), p.below.length, of, stepRanges(p.below))) + (bb.length ? tr("; mezi kroky {0}", segText(bb)) : "");
      else if (m.d < L && bb.length) lim = tr(" · ⚠ pod limitem {0} mm mezi kroky {1} (v polohách kroků nad limitem)", mm(L), segText(bb));
      else if (m.d < L) lim = oneStep(tr(" · ⚠ pod limitem {0} mm v {1} z {2} poloh (kroky {3})", mm(L), p.below.length, of, stepRanges(p.below))) + (m.between ? tr(" · mezi polohami") : "");
      else if (refine && !p.unproven && !invalid.length) lim = tr(" · limit {0} mm dodržen v celém pohybu (spojitě i mezi polohami)", mm(L));
      else lim = tr(" · limit {0} mm dodržen v {1} polohách (mezi polohami nepotvrzeno)", mm(L), of);
    }
    out.push(`${tr("Vůle {0}: nejmenší {1} {2}", pairName(doc, p), val, whereText(m))}${place}${lim}`);
  }
  if (c.moving && c.pairs.length > shown.length) out.push(tr(" … a dalších {0} dvojic (pohyb vůle seznam)", c.pairs.length - shown.length));
  return out;
}

/** záznam s kódem pro protokol */
export type ClrCode = { code: string; args?: unknown[]; text?: string };

/** vlna 27: které dvojice se jen dotýkají (čep v díře téhož průměru) – víc kroků ani času je nepotvrdí, rada je jiná */
function touchText(s: ReturnType<typeof sweepOf>, doc: CadDoc): string {
  if (!s.unprovenContact) return "";
  const pairs = [...new Set((s.open ?? []).filter((x) => x.why === "contact").map((x) => `„${compName(doc, x.a)}“ × „${compName(doc, x.b)}“`))];
  if (!pairs.length) return "";
  return tr("; {0} se po sobě pohybují v dotyku ({1}) – víc kroků to nepotvrdí, pomůže skutečná vůle v modelu (díra větší než čep) nebo vlastní posouzení dvojice", pairs.length === 1 ? tr("díly") : tr("dvojice"), pairs.slice(0, 4).join(", ") + (pairs.length > 4 ? tr(" a další {0}", pairs.length - 4) : ""));
}

/**
 * Záznamy s kódem: ⚠ `clash.clearance` za dvojici pod limitem (kroky, minimum, místo), ⚠ `clash.uncertain` když spojitá kontrola
 * kolizí nepotvrdila úseky, ℹ `clash.discrete` když se kolize kontrolovaly jen v polohách.
 */
export function clearanceCodes(res: Res, doc: CadDoc): ClrCode[] {
  const out: ClrCode[] = [];
  const ext = clearanceOf(res as never);
  const c = ext.clearance;
  if (c && c.limit !== null) {
    const under = belowPairs(c.pairs, c.limit);
    for (const p of under) {
      const g = guideMate(doc, c, p);
      if (g) out.push({ code: "clash.guide", args: [compName(doc, p.a), compName(doc, p.b), mateName(g)], text: tr("„{0}“ × „{1}“ po sobě kloužou podle vazby „{2}“ – vůle 0 je zadaná vazbou, limit se na ni nepoužije", compName(doc, p.a), compName(doc, p.b), mateName(g)) + (res.collisionsChecked ? "" : tr("; zda se díly neprostupují, ukáže pohyb kolize")) });
    }
    for (const p of under.filter((x) => !guideMate(doc, c, x)).slice(0, 8)) {
      const m = p.min!;
      const a = compName(doc, p.a);
      const b = compName(doc, p.b);
      const place = m.p1 && m.p2 ? ` – ${tr("místo")} ${fmtPt(m.p1)} ↔ ${fmtPt(m.p2)}` : "";
      const bb = p.belowBetween ?? [];
      const head = !p.below.length && bb.length
        ? tr("vůle „{0}“ × „{1}“ {2} mm < {3} mm mezi kroky {4} (nejmenší {5})", a, b, mm(m.d), mm(c.limit), segText(bb), whereText(m))
        : oneStep(tr("vůle „{0}“ × „{1}“ {2} mm < {3} mm v krocích {4} (nejmenší {5})", a, b, mm(m.d), mm(c.limit), stepRanges(p.below) || "–", whereText(m))) + (bb.length ? tr("; mezi kroky {0}", segText(bb)) : "");
      out.push({ code: "clash.clearance", args: [a, b, mm(m.d), mm(c.limit)], text: `${head}${place}` });
    }
  }
  if (res.collisionsChecked) {
    const s = sweepOf(res);
    if (s.mode === "partial" && s.unproven)
      out.push({
        code: "clash.uncertain",
        args: [s.unproven],
        text:
          (s.unprovenContact < s.unproven
            ? tr("kolize mezi polohami nepotvrzeny v {0} úsecích (od kroku {1}) – tam jen v polohách; jemnější kroky: pohyb kroky N", s.unproven, s.unprovenAt.join(", "))
            : tr("kolize mezi polohami nepotvrzeny v {0} úsecích (od kroku {1}) – tam jen v polohách", s.unproven, s.unprovenAt.join(", "))) +
          touchText(s, doc) +
          // Q-P1 (w24r4): úseky na mezi zjemnění – mez je v nastavení vůle studie (hloubka půlení, mezipolohy)
          (!s.limits || s.unprovenContact >= s.unproven
            ? ""
            : !s.limits.auto
              ? tr("; nebo vyšší mez zjemnění (nyní hloubka {0}, mezipolohy {1}): pohyb vůle zjemnit hloubka N mezipolohy M", s.limits.depth, s.limits.budget)
              : // w24r11: automatické zjemnění – časový limit, nebo díly mezi polohami tak blízko, že mez posunu nestačí ani v hloubce limitu
                s.limits.time
                ? tr("; automatické zjemnění skončilo na časovém limitu {0} s – pevná mez bez časového limitu: pohyb vůle zjemnit hloubka N mezipolohy M", s.limits.time)
                : tr("; díly jsou mezi polohami téměř v dotyku – mez posunu průnik nevyloučí ani v automatickém zjemnění (hloubka až {0}, mezipolohy až {1})", s.limits.depth, s.limits.budget)),
      });
    else if (s.mode === "discrete") out.push({ code: "clash.discrete", args: [s.poses], text: sweepLabel(res) });
  }
  return out;
}

/** strojová pole vůle na konec řádku `= … motion …` (jen se sledovanou vůlí) */
export function clearanceKv(res: Res): string[] {
  const c = clearanceOf(res as never).clearance;
  if (!c) return [];
  const invalid = invalidMotionSteps(res).length;
  const coverage = invalid ? [`clear.invalid=${invalid}`] : [];
  const n = (v: number) => fmtNum(v, 4);
  const best = c.pairs.find((p) => p.min);
  if (!best?.min) return [`clear.pairs=0`, ...(c.limit !== null ? [`clear.limit=${n(c.limit)}`] : []), ...coverage];
  const m = best.min;
  const of = Math.max(0, ...c.pairs.map((p) => p.series.filter((v) => v !== null && v !== undefined).length));
  const below = c.limit === null ? null : Math.max(0, ...c.pairs.map((p) => p.below.length));
  // úseky mezi kroky pod limitem zvlášť (`clear.below` = jen polohy kroků) – pole jen když nějaký je
  const mid = c.limit === null ? 0 : Math.max(0, ...c.pairs.map((p) => p.belowBetween?.length ?? 0));
  return [
    `clear.min=${n(m.d)}${m.exact ? "" : "+"}`,
    ...(c.limit !== null ? [`clear.limit=${n(c.limit)}`, `clear.below=${below}/${of}`, ...(mid ? [`clear.below.between=${mid}`] : [])] : []),
    `clear.at=${m.between ? `${m.between[0]}-${m.between[1]}` : Math.round(m.pos)}`,
    `clear.pairs=${c.pairs.length}`,
    ...coverage,
  ];
}

/* ───────────────────────── CSV, krok, API, stav ───────────────────────── */

/** sloupce CSV „Vůle A × B [mm]“ (sledované dvojice; u pohyblivých nejvýš 8 nejbližších) */
export function clearanceCsvHead(res: Res, doc: CadDoc): string[] {
  const c = clearanceOf(res as never).clearance;
  if (!c) return [];
  return c.pairs.slice(0, 8).map((p) => tr("Vůle {0} × {1} [mm]", compName(doc, p.a), compName(doc, p.b)));
}
export function clearanceCsvCells(res: Res, i: number): string[] {
  const c = clearanceOf(res as never).clearance;
  if (!c) return [];
  return c.pairs.slice(0, 8).map((p) => {
    const v = p.series[i];
    return v === null || v === undefined ? "" : String(Math.round(v * 1e6) / 1e6).replace(".", ",");
  });
}

/** `pohyb krok N`: vůle sledovaných dvojic v kroku */
export function clearanceStepLines(res: Res, doc: CadDoc, i: number): string[] {
  const c = clearanceOf(res as never).clearance;
  if (!c) return [];
  const out: string[] = [];
  for (const p of c.pairs.slice(0, 8)) {
    const v = p.series[i];
    if (v === null || v === undefined) continue;
    const pts = p.pts[i];
    out.push(`${tr(" vůle {0}: {1} mm", pairName(doc, p), mm(v))}${c.limit !== null && v < c.limit ? tr(" ⚠ pod limitem {0} mm", mm(c.limit)) : ""}${pts ? ` – ${fmtPt(pts[0])} ↔ ${fmtPt(pts[1])}` : ""}`);
  }
  return out;
}

/** vůle pro `window.mncad.motion()`: limit, nejmenší (dvojice, krok, body), dvojice s řadou po krocích; spojitost kontroly */
export function clearanceApi(res: Res, doc: CadDoc) {
  const ext = clearanceOf(res as never);
  const c = ext.clearance;
  const s = res.collisionsChecked ? sweepOf(res) : null;
  const invalid = invalidMotionSteps(res);
  return {
    ...(c
      ? {
          clearance: {
            limit: c.limit,
            moving: c.moving,
            min: c.pairs[0]?.min ? { ...c.pairs[0].min, a: compName(doc, c.pairs[0].a), b: compName(doc, c.pairs[0].b) } : null,
            pairs: c.pairs.map((p) => ({ a: compName(doc, p.a), b: compName(doc, p.b), min: p.min, below: p.below, ...(p.belowBetween?.length ? { belowBetween: p.belowBetween } : {}), series: p.series, unproven: p.unproven })),
            poses: c.poses,
            refined: c.refined,
            ...(invalid.length ? { invalidSteps: invalid } : {}),
          },
        }
      : {}),
    ...(s ? { sweep: s } : {}),
    ...(ext.between?.length ? { between: ext.between.map((h) => ({ k0: h.k0, k1: h.k1, pos: h.pos, t: h.t, motors: h.motors, a: compName(doc, h.a), b: compName(doc, h.b), at: h.p, clashes: h.clashes.length })) } : {}),
  };
}

/** počet sledovaných dvojic s vůlí pod limitem (verdikt `stav` motion=warn – motion-cache.ts `motionVerdict`) */
export function clearanceBelowCount(res: Res, doc?: Pick<CadDoc, "mates">): number {
  const c = clearanceOf(res as never).clearance;
  return c ? belowPairs(c.pairs, c.limit).filter((p) => !doc || !guideMate(doc, c, p)).length : 0;
}

/** věta do řádku „Pohyb:“ ve `stav` (prázdné bez sledované vůle) */
export function clearanceStatusText(res: Res, doc: CadDoc): string {
  const c = clearanceOf(res as never).clearance;
  const invalid = invalidMotionSteps(res);
  if (c && invalid.length) return tr("Vůle nepotvrzena v neřešitelných krocích {0}", stepRanges(invalid));
  if (!c?.pairs.length) return "";
  const p = c.pairs[0];
  if (!p.min) return "";
  const v = p.min.exact ? `${mm(p.min.d)} mm` : tr("nejméně {0} mm", mm(p.min.d));
  const below = belowPairs(c.pairs, c.limit).length;
  return c.limit !== null && below ? tr("vůle {0} {1} < limit {2} mm (⚠ {3} dvojic)", pairName(doc, p), v, mm(c.limit), below) : tr("nejmenší vůle {0} {1}", pairName(doc, p), v);
}

/** úsečka vůle ve 3D pro krok `i`: dvojice s nejmenší vůlí v kroku (body, hodnota, pod limitem) */
export type GapGfx = { p1: Vec3; p2: Vec3; d: number; below: boolean; label: string; min: boolean };
export function gapAt(res: Res | null | undefined, doc: CadDoc, i: number): GapGfx | null {
  if (!res || res.steps[i]?.status === "invalid") return null;
  const c = clearanceOf(res as never).clearance;
  if (!c) return null;
  let best: { p: ClearancePair; d: number; pts: [Vec3, Vec3] } | null = null;
  for (const p of c.pairs) {
    const d = p.series[i];
    const pts = p.pts[i];
    if (d === null || d === undefined || !pts) continue;
    if (!best || d < best.d) best = { p, d, pts };
  }
  if (!best) return null;
  const isMin = !!best.p.min && Math.round(best.p.min.pos) === i && !best.p.min.between && Math.abs(best.p.min.d - best.d) < 1e-9;
  return { p1: best.pts[0], p2: best.pts[1], d: best.d, below: c.limit !== null && best.d < c.limit, min: isMin, label: `${isMin ? `${tr("min")} ` : ""}${mm(best.d)} mm` };
}

/** počet kontaktů se závadou nalezených mezi kroky (zjemnění) – `stav` je nesmí vynechat (jinak „bez průniku“ při průchodu) */
export function betweenFaultCount(res: Res, doc: CadDoc): number {
  const between = clearanceOf(res as never).between;
  if (!between?.length) return 0;
  return betweenSteps({ steps: [], collisionsChecked: true, between }).filter((s) => stepHasFault(doc, s)).length;
}
