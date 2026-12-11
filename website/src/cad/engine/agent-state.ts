/**
 * Hlavička stavu v každé odpovědi nástroje a souhrn pěti verdiktů (vlna 25, kap. 4c.2 a nález A13 plánu).
 *
 * Za protokolem (stručným, plným i textem konzole; CLI, HTTP, `window.mncad.run`, konzole GUI) stojí dva řádky:
 *
 *   J job=<id|none> verified=<0|1> open=<n> missing=<n> cmd=<ok|fail|stop> solid=<valid|invalid|unchecked|none>
 *     origin=<native|imported|undetermined> export=<ok|fail|unchecked|none> link=<verified|broken|unverified|none> rev=<r·…|->
 *   P <jedno pravidlo vybrané podle dalšího kroku>[ · bez zakázky: … začni: zakázka začít …]
 *
 * a pro každý kód ✗ / ⚠ běhu řádek rady (engine/code-advice.ts):
 *
 *   ? <kód> <proč a oprava> → <kapitola návodu>
 *
 * Řádky odpovídají gramatice protokolu (`GRAMMAR.job`, `.rule`, `.advice` v protocol.ts) a stojí AŽ za Σ – stávající
 * strojové čtení (hlavička MNCAD/1, ✗/⚠/ℹ/=/D/F/O/…/Σ) se nemění. JSON nese totéž v poli `agent` (`AgentState`).
 *
 * Pět verdiktů (A13) je zvlášť: výsledek příkazu, platnost tělesa, původ (doklad původu, kap. 4a.3 – cad/provenance.ts), výsledek exportu, ověření odkazu; plus číslo poslední platné revize modelu.
 */
import { AGENT_START } from "../agent-strict-policy";
import { modelRev } from "./result-key";
import { getLang, tr } from "../i18n";
import { activeJob, jobOf, type CadJob } from "../job";
import { originOf, outputOriginKey, outputOriginOf } from "../provenance";
import type { CadDoc } from "../types";
import { adviceFor } from "./code-advice";
import { pendingDims } from "../dim-source";
import { runStatus } from "./protocol";
import type { Entry, RunReport } from "./protocol-types";
export { ADVICE_LINES_MAX, headerLines, withHeader } from "./agent-header";

export type SolidVerdict = "valid" | "invalid" | "unchecked" | "none";
export type ExportVerdict = "ok" | "fail" | "unchecked" | "none";
export type LinkVerdict = "verified" | "broken" | "unverified" | "none";
/** původ výstupu – doklad původu (kap. 4a.3, cad/provenance.ts): native = ověřeno přehráním, imported = s importem, undetermined = neověřeno */
export type OriginVerdict = "native" | "imported" | "undetermined";

export type Verdicts = {
  command: "ok" | "fail" | "stop";
  solid: SolidVerdict;
  origin: OriginVerdict;
  export: ExportVerdict;
  link: LinkVerdict;
  /** poslední revize modelu s platným tělesem (z běhu, jinak ze zakázky) */
  lastValidRev: string | null;
};

export type AgentState = {
  /** zakázka dokumentu (null = bez zakázky) */
  job: { id: string; kind: string; title?: string; ended: boolean } | null;
  verified: boolean;
  open: number;
  missing: number;
  verdicts: Verdicts;
  /** řádek J a řádek P */
  header: [string, string];
  /** rada ke každému kódu ✗ / ⚠ běhu */
  advice: { code: string; fix: string; chapter: string }[];
};

type ReportPart = Pick<RunReport, "stopped" | "ok" | "counts" | "docs" | "files" | "entries"> & Partial<Pick<RunReport, "share" | "shares">>;

const count = (entries: readonly Entry[], pred: (e: Entry) => boolean) => entries.reduce((s, e) => s + (pred(e) ? (e.count ?? 1) : 0), 0);

/** platnost těles dílů běhu: kterékoli neplatné → invalid, kterékoli nekontrolované → unchecked, žádný díl → none */
function solidOf(r: ReportPart, doc: CadDoc | null): SolidVerdict {
  // prázdný díl (výchozí záložka CLI „Nový díl“ bez prvků a bez tělesa) platnost nemá – nesmí z ověřeného tělesa udělat
  // „unchecked“ (vlna 25 a15: kolo po `kontrola přesně` mělo valid=1 vcheck=exact, ale J solid=unchecked)
  const empty = (d: (typeof r.docs)[number]) => d.solids === undefined && d.valid === undefined && d.volume_mm3 === undefined && !!d.features && d.features.ok + d.features.warn + d.features.error === 0;
  const parts = r.docs.filter((d) => d.kind === "part" && (d.solids ?? 1) > 0 && !empty(d));
  if (!parts.length) {
    if (doc && (doc.kind ?? "part") === "part" && doc.features.length && r.entries.some((e) => e.code === "check.invalid" || e.code === "geom.exact-invalid")) return "invalid";
    return "none";
  }
  if (parts.some((d) => d.valid === false)) return "invalid";
  if (r.entries.some((e) => e.code === "check.invalid" || e.code === "geom.exact-invalid")) return "invalid";
  if (parts.some((d) => d.valid !== true)) return "unchecked";
  return "valid";
}

/** výkres ověřený zpětným čtením (R19, ℹ drawing.output-verified) – kontrola souboru výkresu téhož dokumentu */
const DRAWING_FORMATS = new Set(["pdf", "dxf", "dwg", "svg"]);
function fileChecked(r: ReportPart, f: ReportPart["files"][number]): boolean {
  if (f.check) return !f.check.unchecked;
  // dokument projektu (.mncad) není výrobní výstup – zdrojem je deník a štítek původu, ne zpětné čtení (vlna 25 kolo 3, A13)
  if (f.format === "mncad") return true;
  if (DRAWING_FORMATS.has(f.format)) return r.entries.some((e) => e.code === "drawing.output-verified" && (e.doc === undefined || f.doc === undefined || e.doc === f.doc));
  return false;
}

function exportOf(r: ReportPart): ExportVerdict {
  const failed = r.entries.some((e) => e.level === "error" && /^out\.|^drawing\.output-mismatch$/.test(e.code ?? ""));
  if (!r.files.length) return failed ? "fail" : "none";
  if (failed || r.files.some((f) => f.run === "fail" || (f.check && !f.check.ok && !f.check.unchecked))) return "fail";
  if (r.files.some((f) => !fileChecked(r, f))) return "unchecked";
  return "ok";
}

function linkOf(r: ReportPart): LinkVerdict {
  if (r.entries.some((e) => e.code === "share.link-broken" || e.code === "share.stale")) return "broken";
  const verifiedOk = r.entries.some((e) => e.level === "measure" && e.code === "link" && /\bok=1\b/.test(e.text));
  if (verifiedOk) return "verified";
  return r.share || r.shares?.length ? "unverified" : "none";
}

/** pět verdiktů běhu (A13) – stejné v CLI JSON, HTTP, `window.mncad` i GUI */
export function verdictsOf(r: ReportPart, doc: CadDoc | null, job?: CadJob | null): Verdicts {
  const solid = solidOf(r, doc);
  const rev = solid === "valid" && doc && (doc.kind ?? "part") === "part" ? modelRev(doc) : null;
  // původ (vlna 25, kap. 4a.3 – cad/provenance.ts): import kdekoli = imported; native jen po přehrání deníku v této relaci
  // jeden zdroj pravdy s předat a se štítkem STEP / PDF (A13): štítek, který tato relace dala výstupům téže zakázky a revize
  const origin = doc ? (outputOriginOf(outputOriginKey(jobOf(doc)?.id, modelRev(doc))) ?? originOf(doc, modelRev(doc))).kind : "undetermined";
  return { command: runStatus(r).toLowerCase() as Verdicts["command"], solid, origin, export: exportOf(r), link: linkOf(r), lastValidRev: rev ?? job?.lastValidRev ?? null };
}

/** chybějící kóty: položky CHYBÍ posledního protokolu 1 : 1 (předloha, R23) */
export const missingDims = (doc: CadDoc | null): number => (doc?.refList?.protocol?.counts?.missing ?? 0) + pendingDims(doc).length;

/** pravidlo pro další krok (řádek P) */
function nextRule(r: ReportPart, v: Verdicts, missing: number): string {
  if (r.stopped || r.counts.errors > 0) return tr("po chybě: neobcházej – ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mncad report) a pokračuj v MNCADu");
  if (v.solid === "invalid") return tr("těleso je neplatné: oprav prvek ve stromu (upravit prvek …), jiný CAD nepoužívej; neumí-li to MNCAD, označ BLOKOVÁNO a nahlas");
  if (missing > 0) return tr("R23: chybí kóty – zeptej se uživatele nebo je označ „?“; výkres je K POTVRZENÍ, nikdy HOTOVO, žádný skrytý odhad");
  if (r.counts.warnings > 0) return tr("⚠ je otevřený bod: oprav ho v MNCADu nebo nahlas; výsledek nevydávej za hotový");
  if (v.solid === "unchecked") return tr("platnost tělesa neověřena: kontrola přesně; do té doby NEOVĚŘENO");
  if (v.link === "unverified") return tr("odkaz neověřen: odkaz ověřit – teprve pak ho předej");
  if (v.export !== "none" || v.link === "verified") return tr("R24: předávej protokol MNCADu (odkaz, stav, souhrn, otevřené body) – žádné „zkontrolujte si to“");
  return tr("před exportem a předáním: výsledek předává protokol MNCADu – tvrď jen to, co protokol dokládá (R24)");
}

const START_BY_LANG = (): string => AGENT_START[(getLang() as keyof typeof AGENT_START) in AGENT_START ? (getLang() as keyof typeof AGENT_START) : "cs"];

/** stav pro hlavičku z reportu běhu a dokumentu (aktivní záložky) po běhu */
export function agentState(r: ReportPart, doc: CadDoc | null): AgentState {
  const any = jobOf(doc);
  const job = activeJob(doc);
  const v = verdictsOf(r, doc, any);
  const missing = missingDims(doc);
  const open = r.counts.errors + r.counts.warnings + (doc?.refList?.protocol?.counts?.mismatch ?? 0);
  const verified = v.command === "ok" && open === 0 && missing === 0 && (v.solid === "valid" || v.solid === "none") && (v.export === "ok" || v.export === "none") && (v.link === "verified" || v.link === "none");
  const jobTok = any ? (job ? any.id : `${any.id}:ended`) : "none";
  const j = `J job=${jobTok} verified=${verified ? 1 : 0} open=${open} missing=${missing} cmd=${v.command} solid=${v.solid} origin=${v.origin} export=${v.export} link=${v.link} rev=${v.lastValidRev ?? "-"}`;
  let p = nextRule(r, v, missing);
  if (!job) p += any ? tr(" · zakázka {0} je ukončená – nová: {1}", any.id, START_BY_LANG()) : tr(" · bez zakázky: výstup nedostane doklad původu – začni: {0}", START_BY_LANG());
  const codes = [...new Set(r.entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => e.code ?? (e.level === "error" ? "msg.error" : "msg.warn")))];
  const advice = codes.flatMap((code) => {
    const a = adviceFor(code);
    return a ? [{ code, ...a }] : [];
  });
  return {
    job: any ? { id: any.id, kind: any.kind, ...(any.title ? { title: any.title } : {}), ended: !job } : null,
    verified,
    open,
    missing,
    verdicts: v,
    header: [j, `P ${p.replace(/[\r\n]+/g, " ")}`],
    advice,
  };
}

/**
 * Konec běhu: stav do reportu (`report.agent` – JSON) a poslední platná revize do zakázky dokumentu (na místě, bez kroku
 * historie). Volá runReport (aplikace, `window.mncad.run`) i CLI / serve po závěru běhu.
 */
export function attachAgentState<T extends ReportPart & { agent?: AgentState }>(r: T, doc: CadDoc | null): T {
  const s = agentState(r, doc);
  const job = activeJob(doc);
  if (job && s.verdicts.solid === "valid" && s.verdicts.lastValidRev) job.lastValidRev = s.verdicts.lastValidRev;
  r.agent = s;
  return r;
}
