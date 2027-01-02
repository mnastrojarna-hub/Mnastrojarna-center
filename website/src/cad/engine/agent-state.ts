/**
 * Hlavička stavu v každé odpovědi nástroje a souhrn pěti verdiktů (vlna 25, kap. 4c.2 a nález A13 plánu).
 *
 * Za protokolem (stručným, plným i textem konzole; CLI, HTTP, `window.mcad.run`, konzole GUI) stojí dva řádky:
 *
 *   J job=<id|none> verified=<0|1> open=<n> missing=<n> cmd=<ok|fail|stop> solid=<valid|invalid|unchecked|none>
 *     origin=<native|imported|undetermined> export=<ok|fail|unchecked|none> link=<verified|broken|unverified|none> rev=<r·…|->
 *     [physics=<ok|fail|unchecked>] [dims=mismatch]   (KT28-13: jen sestava s pohybovou studií / kóty nesouhlasí s předlohou)
 *   P <jedno pravidlo vybrané podle dalšího kroku>[ · bez zakázky: … začni: zakázka začít …]
 *
 * a pro každý kód ✗ / ⚠ běhu řádek rady (engine/code-advice.ts):
 *
 *   ? <kód> <proč a oprava> → <kapitola návodu>
 *
 * Řádky odpovídají gramatice protokolu (`GRAMMAR.job`, `.rule`, `.advice` v protocol.ts) a stojí AŽ za Σ – stávající
 * strojové čtení (hlavička MCAD/1, ✗/⚠/ℹ/=/D/F/O/…/Σ) se nemění. JSON nese totéž v poli `agent` (`AgentState`).
 *
 * Pět verdiktů (A13) je zvlášť: výsledek příkazu, platnost tělesa, původ (doklad původu, kap. 4a.3 – cad/provenance.ts), výsledek exportu, ověření odkazu; plus číslo poslední platné revize modelu.
 */
import { calcOnly, calcRule } from "../w28vazba/zaver-vypoctu";
import { rollKv, rollText } from "../rollback";
import { blockedOf, blockedRule } from "../w25replay/blocked-state";
import { AGENT_START } from "../agent-strict-policy";
import { modelRev } from "./result-key";
import { getLang, tr } from "../i18n";
import { activeJob, jobOf, journalOf, type CadJob } from "../job";
import { blockedLinkVerdict } from "../w25msg4/blocked-link";
import { deliveredInRun, deliveredRule } from "../w25k17z/delivered-rule";
import { docImports, handoverOf, originOf, outputOriginKey, outputOriginOf, type HandoverRecord } from "../provenance";
import { linkKvUrl } from "./share-content";
import { resolvedStaleCount } from "../w25jobfix/resolved-open";
import { handoverOpenCount } from "../w25msg/open-sync";
import type { CadDoc } from "../types";
import { adviceFor } from "./code-advice";
import { LINK_UNVERIFIED } from "../w25drw5/link-unverified";
import { linkOkAt } from "../w25verd17/link-ok";
import { pendingDims } from "../dim-source";
import { jobBriefChanges } from "../w25a21g/brief-diff";
import { runStatus } from "./protocol";
import { dimsOf, partsKv, physicsOf, physicsReason, type DimsVerdict, type PhysicsVerdict } from "../w28pohyb/verdict-parts";
import { skippedAdvice, uncheckedExportRule, withScope, type AdviceScope } from "../w25pravda19/exact-scope";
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
  /** KT28-13: fyzika pohybu (kritérium, vazby, jemnější krok) a kóty – none = není co posuzovat */
  physics?: PhysicsVerdict;
  dims?: DimsVerdict;
  /** poslední revize modelu s platným tělesem (z běhu, jinak ze zakázky) */
  lastValidRev: string | null;
};

export type AgentState = {
  /** zakázka dokumentu (null = bez zakázky) */
  job: { id: string; kind: string; title?: string; ended: boolean } | null;
  /** deník, který si vede CLI samo u dokumentu bez zakázky (KT28-20) */
  journal?: string;
  verified: boolean;
  open: number;
  missing: number;
  verdicts: Verdicts;
  /** řádek J a řádek P */
  header: [string, string];
  /** rada ke každému kódu ✗ / ⚠ běhu */
  advice: { code: string; fix: string; chapter: string; /** kolo 19 (N19-14): rozsah rady – těleso modelu × soubor výstupu */ scope?: AdviceScope }[];
  /** posuvník stromu vrácen (kolo 18): `k/n` = staví se k z n prvků; chybí = posuvník na konci */
  roll?: string;
  /** kolo 16 (CLI16-07): kolik rad se vejde za stručný protokol, aby ✗ a ⚠ zůstala vidět (jinak ADVICE_LINES_MAX) */
  adviceShown?: number;
};

type ReportPart = Pick<RunReport, "stopped" | "ok" | "counts" | "docs" | "files" | "entries"> & Partial<Pick<RunReport, "share" | "shares">>;

const count = (entries: readonly Entry[], pred: (e: Entry) => boolean) => entries.reduce((s, e) => s + (pred(e) ? (e.count ?? 1) : 0), 0);

/** platnost těles dílů běhu: kterékoli neplatné → invalid, kterékoli nekontrolované → unchecked, žádný díl → none */
function solidOf(r: ReportPart, doc: CadDoc | null): SolidVerdict {
  // prázdný díl (výchozí záložka CLI „Nový díl“ bez prvků a bez tělesa) platnost nemá – nesmí z ověřeného tělesa udělat
  // „unchecked“ (vlna 25 a15: kolo po `kontrola přesně` mělo valid=1 vcheck=exact, ale J solid=unchecked)
  // (vlna 25 kolo 4: i souhrn bez počtů prvků – prázdná relace `mcad overit` hlásila solid=unchecked)
  const empty = (d: (typeof r.docs)[number]) => d.solids === undefined && d.valid === undefined && d.volume_mm3 === undefined && (!d.features || d.features.ok + d.features.warn + d.features.error === 0);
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

/**
 * výkres ověřený zpětným čtením (R19, ℹ drawing.output-verified) – kontrola souboru výkresu téhož dokumentu.
 * Q26-07: kusovník CSV je také výstup výstupní brány (ℹ „CSV ověřeno zpětným čtením: řádky kusovníku n/n“) – dřív mezi formáty
 * chyběl, takže ověřený CSV dával `export=unchecked` vedle „HOTOVO pro výrobu“. Záznam ověření nese `data.format`
 * (a `data.file`, když soubor zná): ověření PDF tak nepotvrdí CSV ani jiný soubor CSV (např. export pohybu).
 */
const DRAWING_FORMATS = new Set(["pdf", "dxf", "dwg", "svg", "csv"]);
type VerifiedData = { format?: string; file?: string };
export function fileChecked(r: Pick<ReportPart, "entries">, f: ReportPart["files"][number]): boolean {
  if (f.check) return !f.check.unchecked;
  // dokument projektu (.mcad) není výrobní výstup – zdrojem je deník a štítek původu, ne zpětné čtení (vlna 25 kolo 3, A13)
  if (f.format === "mcad") return true;
  if (!DRAWING_FORMATS.has(f.format)) return false;
  return r.entries.some((e) => {
    if (e.code !== "drawing.output-verified" || !(e.doc === undefined || f.doc === undefined || e.doc === f.doc)) return false;
    const d = (e.data ?? null) as VerifiedData | null;
    // záznam bez dat (starší cesta): platí pro soubor výkresu, ne pro CSV (ten může být i jiný výstup téhož dokumentu)
    if (!d || typeof d !== "object" || !d.format) return f.format !== "csv";
    return d.format === f.format && (d.file === undefined || d.file === f.name);
  });
}

function exportOf(r: ReportPart): ExportVerdict {
  const failed = r.entries.some((e) => e.level === "error" && /^out\.|^drawing\.output-mismatch$/.test(e.code ?? ""));
  // vlna 25 kolo 9 (msg, cizí agent T03): uložený projekt (.mcad) není výrobní výstup – jen s ním J říká export=none, ne ok
  if (!r.files.some((f) => f.format !== "mcad")) return failed || r.files.some((f) => f.run === "fail") ? "fail" : "none";
  if (failed || r.files.some((f) => f.run === "fail" || (f.check && !f.check.ok && !f.check.unchecked))) return "fail";
  if (r.files.some((f) => !fileChecked(r, f))) return "unchecked";
  return "ok";
}

/**
 * Ověření odkazu (A13): rozhoduje POSLEDNÍ odkaz běhu (ten předá `předat … odkaz` i řádek O) – ověřený jako příjemce
 * (`odkaz ověřit`, ✓ ok=1) po posledním ✗ / ⚠ odkazu = verified; záznam předání téže zakázky a revize (provenance.ts
 * `handoverOf`) s týmž ověřeným odkazem platí také – stav předání, J a P tak vycházejí z jednoho záznamu.
 */
function linkOf(r: ReportPart, rec: HandoverRecord | null): LinkVerdict {
  const urls = [...(r.shares ?? []).map((s) => s.url), ...(r.share ? [r.share.url] : [])];
  const last = urls[urls.length - 1] ?? null;
  const lastIdx = (pred: (e: Entry) => boolean) => r.entries.reduce((n, e, i) => (pred(e) ? i : n), -1);
  const iBad = lastIdx((e) => e.code === "share.link-broken" || e.code === "share.stale");
  const iOk = lastIdx((e) => e.level === "measure" && e.code === "link" && /\bok=1\b/.test(e.text) && (!last || e.text.includes(`url=${linkKvUrl(last)}`)) && linkOkAt(r.entries, r.entries.indexOf(e))); // kolo 17 (verd, AG17-11): ok=1 se ⚠ share.stale téhož ověření není ověření
  // vlna 25 kolo 14 (drw5, T03): nedostupné úložiště = neověřeno, ne „broken“ (obsah nesedí jen u ✗ share.link-broken / ⚠ share.stale)
  const iUnv = lastIdx((e) => e.code === LINK_UNVERIFIED);
  if (iBad >= 0 && iBad > iOk && iBad > iUnv) return "broken";
  if (iUnv >= 0 && iUnv > iOk) return "unverified";
  if (iOk >= 0) return "verified";
  // kolo 14 (int14, cizí agent T03): neověřený odkaz zprávy BLOKOVÁNO (w25msg4/blocked-link.ts) = unverified, ne broken
  if (last && rec?.link?.url === last) return rec.link.verified ? "verified" : rec.link.unverified ? "unverified" : "broken";
  if (!last) return blockedLinkVerdict(rec) ?? "none"; // kolo 13 (msg4): odkaz zprávy BLOKOVÁNO (w25msg4/blocked-link.ts)
  return "unverified";
}

/** výsledek `zakázka ověřit "výstup" "deník"` / `mcad overit` v běhu (výpis `= … verdict=… file=… job=…`) */
export function fileVerdictOf(r: Pick<RunReport, "entries">): { kind: OriginVerdict; job: string | null; file: string; latest: boolean | null } | null {
  for (let i = r.entries.length - 1; i >= 0; i--) {
    const e = r.entries[i];
    if (e.level !== "measure") continue;
    const m = /\bverdict=(native|imported|undetermined)\b.*?\bfile=("(?:[^"\\]|\\.)*"|\S+).*?\bjob=(\S+)/.exec(e.text);
    if (!m) continue;
    const lat = /\blatest=([01])\b/.exec(e.text);
    return { kind: m[1] as OriginVerdict, file: m[2].replace(/^"|"$/g, ""), job: m[3] === "-" ? null : m[3], latest: lat ? lat[1] === "1" : null };
  }
  return null;
}

/** pět verdiktů běhu (A13) – stejné v CLI JSON, HTTP, `window.mcad` i GUI */
export function verdictsOf(r: ReportPart, doc: CadDoc | null, job?: CadJob | null): Verdicts {
  const solid = solidOf(r, doc);
  const rev = solid === "valid" && doc && (doc.kind ?? "part") === "part" ? modelRev(doc) : null;
  // původ (vlna 25, kap. 4a.3 – cad/provenance.ts): import kdekoli = imported; native jen po přehrání deníku v této relaci
  // jeden zdroj pravdy s předat a se štítkem STEP / PDF (A13): štítek, který tato relace dala výstupům téže zakázky a revize
  const key = doc ? outputOriginKey(jobOf(doc)?.id, modelRev(doc)) : null;
  let origin: OriginVerdict = doc && key ? (outputOriginOf(key) ?? originOf(doc, modelRev(doc))).kind : "undetermined";
  // relace bez zakázky, která jen ověřila hotový výstup (`mcad overit`): původ = verdikt ověření (vlna 25 kolo 4, A13 bod 3)
  const fv = !jobOf(doc) && (!doc || !docImports(doc).length) ? fileVerdictOf(r) : null;
  if (fv) origin = fv.kind;
  return { command: runStatus(r).toLowerCase() as Verdicts["command"], solid, origin, export: exportOf(r), link: linkOf(r, key ? handoverOf(key) : null), physics: physicsOf(doc), dims: dimsOf(doc), lastValidRev: rev ?? job?.lastValidRev ?? null };
}

/** chybějící kóty: položky CHYBÍ posledního protokolu 1 : 1 (předloha, R23) */
export const missingDims = (doc: CadDoc | null): number => (doc?.refList?.protocol?.counts?.missing ?? 0) + pendingDims(doc).length;

/** pravidlo pro další krok (řádek P) */
function nextRule(r: ReportPart, v: Verdicts, missing: number): string {
  // ZV28: nevyhovující výpočet je výsledek návrhu, ne závada programu – jen když nic jiného otevřené není
  const calc = r.counts.errors + r.counts.warnings > 0 && v.solid !== "invalid" && !missing ? calcOnly(r.entries) : null;
  if (calc) return calcRule(calc, !!r.stopped);
  if (r.stopped || r.counts.errors > 0) return tr("po chybě: neobcházej – ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mcad report) a pokračuj v MCADu");
  if (v.solid === "invalid") return tr("těleso je neplatné: oprav prvek ve stromu (upravit prvek …), jiný CAD nepoužívej; neumí-li to MCAD, označ BLOKOVÁNO a nahlas");
  if (missing > 0) return tr("R23: chybí kóty – zeptej se uživatele nebo je označ „?“; výkres je K POTVRZENÍ, nikdy HOTOVO, žádný skrytý odhad");
  if (r.counts.warnings > 0) return tr("⚠ je otevřený bod: oprav ho v MCADu nebo nahlas; výsledek nevydávej za hotový");
  if (v.solid === "unchecked") return tr("platnost tělesa neověřena: kontrola přesně; do té doby NEOVĚŘENO");
  if (v.link === "unverified") return tr("odkaz neověřen: odkaz ověřit – teprve pak ho předej");
  const phys = physicsReason(v.physics); // KT28-13: spočítaný pohyb bez kritéria není ověřený
  if (phys) return phys;
  const unchecked = uncheckedExportRule(r, v.export, (f) => fileChecked(r, f)); // kolo 19 (pravda, N19-14): neověřený soubor → nejdřív přesná kontrola souboru, ne předat
  if (unchecked) return unchecked;
  if (deliveredInRun(r.entries)) return deliveredRule(); // kolo 17a (w25k17z/delivered-rule.ts): běh sám předal HOTOVO → „předáno“
  if (v.export !== "none" || v.link === "verified") return tr("R24: předej příkazem předat – odpověď uživateli = předávací zpráva MCADu (predani.txt) beze změny a nic jiného (otázky ke kótám „?“ už ve zprávě jsou)") // kolo 13 (msg4): dřív „navíc jen otázky“ – v rozporu s R24;
  return tr("před exportem a předáním: výsledek předává protokol MCADu – tvrď jen to, co protokol dokládá (R24)");
}

/** pravidlo P pro běh, který jen ověřil hotový výstup (`mcad overit`, `zakázka ověřit "výstup" "deník"`) */
function fileVerdictRule(r: ReportPart, fv: NonNullable<ReturnType<typeof fileVerdictOf>>): string {
  if (r.stopped || r.counts.errors > 0) return tr("ověření výstupu „{0}“ selhalo: výstup nepředávej – exportuj znovu ze zakázky v MCADu; nejde-li to, BLOKOVÁNO a nahlas (mcad report)", fv.file);
  if (fv.latest === false) return tr("„{0}“ není poslední revize: předej soubor poslední revize (základní název ve výstupní složce) a ověř ho znovu", fv.file);
  if (fv.kind === "native") return tr("„{0}“: NATIVNÍ – ověřeno přehráním deníku; předávej verdikt protokolem MCADu (R24)", fv.file);
  return tr("„{0}“: {1} – výstup bez štítku NATIVNÍ se nepřijímá; postav díl nativně v zakázce, jinak BLOKOVÁNO a nahlas", fv.file, fv.kind === "imported" ? tr("S IMPORTEM") : tr("NEOVĚŘENO"));
}

const START_BY_LANG = (): string => AGENT_START[(getLang() as keyof typeof AGENT_START) in AGENT_START ? (getLang() as keyof typeof AGENT_START) : "cs"];

/** kolo 10 (a21g, V9-7): ` brief=changed:N` – pozdější zadání zakázky přepsalo hodnoty dřívějšího (jinak nic) */
const briefTok = (job: CadJob | null): string => {
  const n = job ? jobBriefChanges(job.journal) : 0;
  return n ? ` brief=changed:${n}` : "";
};

/** stav pro hlavičku z reportu běhu a dokumentu (aktivní záložky) po běhu */
export function agentState(r: ReportPart, doc: CadDoc | null): AgentState {
  const any = jobOf(doc);
  const job = activeJob(doc);
  const v0 = verdictsOf(r, doc, any);
  // vlna 25 kolo 8 (jobfix): ⚠ share.stale starého odkazu, který běh nahradil novým ověřeným, už není otevřený bod (w25jobfix/resolved-open.ts)
  const resolved = resolvedStaleCount(r.entries, [...(r.shares ?? []).map((s) => s.url), ...(r.share ? [r.share.url] : [])].pop() ?? null, v0.link === "verified");
  if (resolved) r = { ...r, counts: { ...r.counts, warnings: Math.max(0, r.counts.warnings - resolved) } };
  const v = v0;
  const missing = missingDims(doc);
  // vlna 25 kolo 6: trvalé BLOKOVÁNO zakázky (předat blokováno "…" až do předat odblokovat) = otevřený bod každého běhu
  const blocked = job ? blockedOf(doc) : null;
  // vlna 25 kolo 9 (msg): běh s předáním – open = body předávací zprávy (tentýž seznam, w25msg/open-sync.ts)
  const msgOpen = handoverOpenCount(r, resolved, doc?.refList?.protocol?.counts?.mismatch ?? 0);
  // posuvník stromu (kolo 18, rollback.ts): vrácený model je otevřený bod – verified=0, J nese `roll=k/n`, P radí strom na konec
  const roll = rollKv(doc);
  const open = msgOpen ?? r.counts.errors + r.counts.warnings + (doc?.refList?.protocol?.counts?.mismatch ?? 0) + (blocked ? 1 : 0) + (roll ? 1 : 0);
  // vlna 25 kolo 14 (drw5, bod 6): prázdný běh (bez tělesa a bez dokladu původu – první J po `mcad start`) nic neověřil:
  // verified=1 smí jen tam, kde je co ověřit (platné těleso nebo doklad původu výstupu)
  // (i v prohlížeči, kde souhrn běhu nese i těla jiných záložek: prázdný aktivní díl bez dokladu původu nic neověřil)
  const emptyPart = !!doc && (doc.kind ?? "part") === "part" && !doc.features.length;
  const nothing = v.origin === "undetermined" && (v.solid === "none" || emptyPart);
  const verified = !nothing && v.command === "ok" && open === 0 && missing === 0 && (v.solid === "valid" || v.solid === "none") && (v.export === "ok" || v.export === "none") && (v.link === "verified" || v.link === "none") && (v.physics ?? "none") !== "unchecked" && v.physics !== "fail";
  // `mcad overit` (relace bez zakázky): J popisuje ověřený výstup – zakázku z jeho štítku a verdikt, ne prázdnou relaci
  const fv = any ? null : fileVerdictOf(r);
  const jobTok = any ? (job ? any.id : `${any.id}:ended`) : (fv?.job ?? "none");
  const auto = any ? null : (journalOf(doc)?.id ?? null);
  const j = `J job=${jobTok} verified=${verified ? 1 : 0} open=${open} missing=${missing} cmd=${v.command} solid=${v.solid} origin=${v.origin} export=${v.export} link=${v.link} rev=${v.lastValidRev ?? "-"}${roll ? ` roll=${roll}` : ""}${partsKv(v.physics ?? "none", v.dims ?? "none")}${briefTok(any)}${auto ? ` journal=${auto}` : ""}`;
  let p = nextRule(r, v, missing);
  if (fv) p = fileVerdictRule(r, fv);
  else if (blocked) p = blockedRule(blocked.reason);
  else if (roll && !(r.stopped || r.counts.errors > 0)) p = tr("model je vrácen posuvníkem stromu {0} – výstup ani předání z něj nevydávej: strom na konec, ověř výsledek, teprve pak export / předat", rollText(doc!) ?? roll);
  else if (!job) p += any ? tr(" · zakázka {0} je ukončená – nová: {1}", any.id, START_BY_LANG()) : r.entries.some((e) => e.code === "job.active") ? tr(" · model stojí mimo běžící zakázku: vynech řádek zakázka začít a pokračuj v relaci zakázky (--resume <výstupní složka>/session.mcad-ws)") : auto ? tr(" · deník {0} vede MCAD sám, původ doloží: zakázka ověřit; zakázku se zadáním začni: {1}", auto, START_BY_LANG()) : tr(" · bez zakázky: výstup nedostane doklad původu – začni: {0}", START_BY_LANG());
  // MG27-15: id zakázky v řádku `zakázka začít` a v J se smí lišit jen s vysvětlením (J popisuje aktivní dokument)
  const started = r.entries.map((e) => /^job=(\S+) kind=\S+.* rules=/.exec(e.text)?.[1]).filter((x): x is string => !!x).pop();
  if (started && any && any.id !== started) p += tr(" · J patří zakázce {0} aktivního dokumentu (otevřený soubor ji nese), zakázka {1} začatá v tomto běhu platí pro dokumenty, které běh založí", any.id, started);
  const codes = [...new Set(r.entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => e.code ?? (e.level === "error" ? "msg.error" : "msg.warn")))];
  // kolo 19 (pravda, N19-14): vynechaná přesná kontrola (souboru / tělesa) je rada s rozsahem; rady kódů kontroly nesou rozsah
  const advice = [
    ...skippedAdvice(r),
    ...codes.flatMap((code) => {
      const a = adviceFor(code);
      return a ? [withScope({ code, ...a })] : [];
    }),
  ];
  return {
    job: any ? { id: any.id, kind: any.kind, ...(any.title ? { title: any.title } : {}), ended: !job } : null,
    ...(auto ? { journal: auto } : {}),
    verified,
    open,
    missing,
    verdicts: v,
    header: [j, `P ${p.replace(/[\r\n]+/g, " ")}`],
    advice,
    ...(roll ? { roll } : {}),
  };
}

/**
 * Konec běhu: stav do reportu (`report.agent` – JSON) a poslední platná revize do zakázky dokumentu (na místě, bez kroku
 * historie). Volá runReport (aplikace, `window.mcad.run`) i CLI / serve po závěru běhu.
 */
export function attachAgentState<T extends ReportPart & { agent?: AgentState }>(r: T, doc: CadDoc | null): T {
  const s = agentState(r, doc);
  const job = activeJob(doc);
  if (job && s.verdicts.solid === "valid" && s.verdicts.lastValidRev) job.lastValidRev = s.verdicts.lastValidRev;
  r.agent = s;
  return r;
}
