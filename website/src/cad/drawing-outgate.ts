/**
 * Výstupní brána výkresu (vlna 24, R19–R21) – JEDNO místo, kterým projdou všechny cesty agenta k souboru výkresu
 * (`výkres export`, `výkres export … dokument`, CLI `--formats`, HTTP, `window.mcad.exportDrawing`):
 *
 *  1. otevřené body listu (R21): varování listu (pohled se nevešel, nepředepsané tolerance, neúplné kóty listu člověka, kóty
 *     po změně modelu mimo geometrii, ztracené úpravy, uzavřené řetězce kót R18b …), překryvy na listu a body hostitele
 *     (neplatné těleso modelu, vydaný list ze starší revize). Agent: list s otevřenými body nese razítko „PRACOVNÍ“.
 *  2. zápis souboru,
 *  3. zpětné čtení souboru a porovnání s listem (R19 / R18c – cad/drawing-outcheck.ts): rozdíl = ✗ a export agenta se odmítne.
 *  4. stav výstupu: „hotovo“ jen bez ✗ a bez otevřených bodů, jinak „pracovní“ se seznamem bodů.
 *
 * Člověk v GUI dostane totéž jako hlášku u exportu (soubor se zapíše vždy, razítko se nepřidá).
 */
import { outStateCode, outStateLine, type OutStateCode } from "./drawing-confirm";
import { toDxf, toSvg, type DrawingResult } from "./drawing";
import { verifyDrawingOutput, type OutCheck } from "./drawing-outcheck";
import { CodedError } from "./engine/codes";
import { tr } from "./i18n";
import { parseSheetStamp, stampDxfOrigin, originStampText, type Origin } from "./provenance";

export type OutStateName = "hotovo" | "pracovní";
/** stav výstupu (R21): `open` = konkrétní otevřené body (prázdné = hotovo) */
export type OutState = { state: OutStateName; open: string[] };
/** výsledek brány pro protokol / API: souhrn zpětného čtení a stav výstupu */
export type OutGate = { check: Pick<OutCheck, "state" | "line" | "errors" | "warnings"> & { sheets?: OutCheck["sheets"] }; state: OutState };

/** list do brány: hotový list, název a varování z výpočtu listu (renderSheet) */
export type GateSheet = { out: DrawingResult; name: string; warnings?: readonly string[]; lost?: number };

/** jednotka razítka stavu na listu (R19 ji počítá jako text listu) */
export const STAMP_UNIT = "state:working";

/** text razítka „PRACOVNÍ“ na listu (R21) */
export const workingStampText = (n: number) => tr("PRACOVNÍ – neuvolněno pro výrobu, otevřené body: {0}", n);

/**
 * Razítko stavu „PRACOVNÍ“ na listu (R21): v horním okraji listu mezi hranou listu a rámem (ISO 5457 – 10 mm), vlevo
 * od středové značky, tučně a červeně; nic nepřekryje (okraj je volný, zóny listu mají čísla u středů polí).
 */
export function stampWorking(out: DrawingResult, n: number): DrawingResult {
  if (out.texts.some((t) => t.u === STAMP_UNIT)) return out;
  const x = (out.frameRect?.x ?? 20) + 2;
  const y = Math.max(3.2, (out.frameRect?.y ?? 10) - 3);
  const texts = [...out.texts, { x, y, s: workingStampText(n), size: 3, bold: true, brand: true, layer: "text" as const, u: STAMP_UNIT }];
  return { ...out, texts, svg: toSvg(out.sheet.w, out.sheet.h, out.polys, texts), dxf: toDxf(out.sheet.h, out.polys, texts, out.dimLook) };
}

/** jednotka razítka původu na listu (vlna 25, kap. 4a.3 – cad/provenance.ts) */
export const ORIGIN_UNIT = "state:origin";

/**
 * Razítko původu (NATIVNÍ / S IMPORTEM / NEOVĚŘENO) na listu: v dolním okraji listu pod rámem vlevo, malým písmem –
 * pod razítkem výkresu, nic nepřekryje. Strojová značka `[N:…]` na konci textu (cad/provenance.ts `parseSheetStamp`).
 */
export function stampOrigin(out: DrawingResult, text: string): DrawingResult {
  if (out.texts.some((t) => t.u === ORIGIN_UNIT)) return out;
  const fr = out.frameRect;
  const x = (fr?.x ?? 20) + 2;
  const y = fr ? Math.min(out.sheet.h - 1.2, fr.y + fr.h + Math.max(2.4, (out.sheet.h - fr.y - fr.h) * 0.6)) : out.sheet.h - 2;
  const texts = [...out.texts, { x, y, s: text, size: 2, layer: "text" as const, u: ORIGIN_UNIT }];
  return { ...out, texts, svg: toSvg(out.sheet.w, out.sheet.h, out.polys, texts), dxf: toDxf(out.sheet.h, out.polys, texts, out.dimLook) };
}

/** text razítka původu (jakýkoli jazyk – rozhoduje strojová značka na konci) */
export const isOriginText = (s: string): boolean => parseSheetStamp(s) !== null;
/** strojová značka z textu razítka původu */
export const originTextOf = (s: string) => parseSheetStamp(s);

/**
 * Otevřené body listů (R21) před zápisem: varování listů, ztracené kóty, překryvy na listu a body hostitele `extra`.
 * U více listů s názvem listu. Bez duplicit.
 */
export async function openPoints(sheets: readonly GateSheet[], extra: readonly string[] = []): Promise<string[]> {
  const [{ overlapIssueText }, { fullOverlaps }] = await Promise.all([import("./drawing-overlaps"), import("./w26vykres/frame-gap")]);
  const multi = sheets.length > 1;
  const out: string[] = [];
  for (const s of sheets) {
    const at = multi ? `${s.name}: ` : "";
    for (const w of s.warnings ?? []) out.push(at + w);
    if (s.lost) out.push(at + tr("Kóty a poznámky bez geometrie: {0}", s.lost));
    // vlna 26 (M1, A18): i otevřený bod jmenuje kótu id listu a1…aN („čára kóty a5“, dřív vnitřní „fzzw1nb“, které výkres upravit nezná)
    const all = fullOverlaps(s.out);
    const ref = s.out.annRefs;
    const ov = overlapIssueText(ref ? { ...all, hits: all.hits.map((h) => ({ ...h, what: h.what.replace(/(\S+)(?=$| × )/g, (id) => ref[id] ?? id) })) } : all);
    if (ov) out.push(at + tr("překryvy na listu: {0}", ov));
  }
  out.push(...extra);
  return [...new Set(out.map((x) => x.trim()).filter(Boolean))];
}

const FMT = (f: string) => f.toUpperCase();

/**
 * Brána souboru výkresu: otevřené body → (agent) razítko „PRACOVNÍ“ → zápis `write` → zpětné čtení a porovnání. Agent:
 * rozdíl souboru proti listu = ✗ `drawing.output-mismatch` (výjimka – soubor se nedoručí). Vrací soubor, souhrn kontroly
 * a stav výstupu. `extra` = otevřené body hostitele (neplatné těleso, starší revize modelu), `bomRows` = řádky kusovníku (CSV).
 */
export async function gateOutput<F extends { data: Uint8Array }>(
  sheets: readonly GateSheet[],
  format: string,
  write: (sheets: readonly GateSheet[]) => Promise<F>,
  o: { agent: boolean; extra?: readonly string[]; fonts?: import("./pdf").PdfFonts; bomRows?: number; /** štítek původu dokumentu (vlna 25, 4a.3): razítko na listu, komentář DXF */ origin?: Origin },
): Promise<{ file: F; gate: OutGate }> {
  const open = await openPoints(sheets, o.extra);
  // razítko původu na každém listu (PDF, DXF, DWG, SVG, PNG) – i pro člověka; CSV kusovníku ne
  if (o.origin && format !== "csv") {
    const t = originStampText(o.origin);
    sheets = sheets.map((s) => ({ ...s, out: stampOrigin(s.out, t) }));
  }
  const stamp = (list: readonly GateSheet[], n: number) => (o.agent && format !== "csv" ? list.map((s) => ({ ...s, out: stampWorking(s.out, n) })) : list);
  let cur = open.length ? stamp(sheets, open.length) : sheets;
  let file = await write(cur);
  let check = await verifyDrawingOutput(cur, format, file.data, { ...(o.fonts ? { fonts: o.fonts } : {}), ...(o.bomRows !== undefined ? { bomRows: o.bomRows } : {}) });
  // nálezy jen ze souboru (překryv textů kót podle šířek písma PDF, obsah navíc) – otevřené body; list bez razítka ho dostane
  const fileOnly = check.warnings.filter((w) => !open.some((x) => x.includes(w)));
  if (fileOnly.length) {
    open.push(...fileOnly.map((w) => tr("výstup {0}: {1}", FMT(format), w)));
    if (cur === sheets && o.agent && format !== "csv") {
      cur = stamp(sheets, open.length);
      file = await write(cur);
      check = await verifyDrawingOutput(cur, format, file.data, { ...(o.fonts ? { fonts: o.fonts } : {}), ...(o.bomRows !== undefined ? { bomRows: o.bomRows } : {}) });
    }
  }
  if (check.state === "unverified") open.push(check.line);
  if (check.state === "mismatch" && o.agent) throw new CodedError("drawing.output-mismatch", [FMT(format), check.errors.join("; ")], undefined, "error");
  if (check.state === "mismatch") open.push(...check.errors.map((x) => tr("výstup {0}: {1}", FMT(format), x)));
  const state: OutState = { state: open.length ? "pracovní" : "hotovo", open };
  // DXF jednoho listu: strojový štítek původu i jako komentář (skupina 999) na začátku souboru – až po zpětném čtení
  if (o.origin && format === "dxf" && !(file as { files?: unknown }).files) {
    const txt = new TextDecoder().decode(file.data);
    if (/^\s*(?:999\r?\n[^\n]*\r?\n\s*)*0\r?\nSECTION/.test(txt)) file = { ...file, data: new TextEncoder().encode(stampDxfOrigin(txt, o.origin)) };
  }
  return { file, gate: { check: { state: check.state, line: check.line, errors: check.errors, warnings: check.warnings, sheets: check.sheets }, state } };
}

/** text razítka „PRACOVNÍ“ v souboru (s libovolným počtem bodů; česky i v jazyce rozhraní) */
function isStampText(s: string): boolean {
  const pat = (t: string) => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("999", "\\d+")}$`);
  return pat(workingStampText(999)).test(s) || pat("PRACOVNÍ – neuvolněno pro výrobu, otevřené body: 999").test(s);
}

/**
 * Ověření hotového souboru výkresu (R19 – `výkres ověřit výstup "soubor"`): soubor se přečte zpět a porovná s listy, jak
 * je dokument spočítá teď. Razítko stavu v souboru se nepočítá jako text listu, ale musí odpovídat stavu: soubor bez
 * razítka u listu s otevřenými body (nebo s razítkem u listu bez nich) je otevřený bod „exportujte znovu“. Nic nevyhazuje –
 * rozdíl vrátí jako `check.state` „mismatch“ s výpisem (příkaz ho ohlásí ✗).
 */
export async function verifyFile(sheets: readonly GateSheet[], format: string, bytes: Uint8Array, o: { extra?: readonly string[]; fonts?: import("./pdf").PdfFonts; bomRows?: number; /** razítko původu v souboru (vlna 25) – text předá sem, list ho nenese */ onOrigin?: (s: string) => void } = {}): Promise<OutGate & { stamped: boolean }> {
  const open = await openPoints(sheets, o.extra);
  let stamped = false;
  const check = await verifyDrawingOutput(sheets, format, bytes, {
    ...(o.fonts ? { fonts: o.fonts } : {}),
    ...(o.bomRows !== undefined ? { bomRows: o.bomRows } : {}),
    skipText: (s) => (isOriginText(s) ? (o.onOrigin?.(s), true) : isStampText(s) && (stamped = true)),
  });
  const before = open.length;
  for (const w of check.warnings) if (!open.some((x) => x.includes(w))) open.push(tr("výstup {0}: {1}", FMT(format), w));
  const readable = check.state !== "unverified" && format !== "csv";
  if (readable && before && !stamped) open.push(tr("soubor nenese stav „PRACOVNÍ“, ač má list otevřené body – před předáním exportujte znovu (výkres export …)"));
  if (readable && !open.length && stamped) open.push(tr("soubor nese razítko „PRACOVNÍ“, list už otevřené body nemá – exportujte znovu (výkres export …)"));
  if (check.state === "unverified") open.push(check.line);
  if (check.state === "mismatch") open.push(...check.errors.map((x) => tr("výstup {0}: {1}", FMT(format), x)));
  const state: OutState = { state: open.length ? "pracovní" : "hotovo", open };
  return { check: { state: check.state, line: check.line, errors: check.errors, warnings: check.warnings, sheets: check.sheets }, state, stamped };
}

/** jednořádkový text stavu výstupu („PRACOVNÍ – otevřené body (2): …“ / „HOTOVO pro výrobu – …“) */
export function stateText(s: OutState): string {
  return s.state === "hotovo" ? `${tr("HOTOVO pro výrobu – audit bez ✗ a bez otevřených bodů")} ${tr("(platí pro úplnost a čitelnost výkresu; funkci konstrukce ani odhadnuté rozměry neposuzuje)")}` : tr("PRACOVNÍ – otevřené body ({0}): {1}", s.open.length, s.open.map((x, i) => `${i + 1}) ${x}`).join(" "));
}

/**
 * Záznamy protokolu brány (všechny cesty agenta stejně): ℹ drawing.output-verified „PDF ověřeno zpětným čtením: kóty 12/12 …“
 * a stav výstupu ⚠ drawing.output-working „PRACOVNÍ – otevřené body …“ / ℹ drawing.output-ready „HOTOVO pro výrobu …“.
 */
export function gateEntries(g: OutGate): { code: "drawing.output-verified" | OutStateCode; args: string[] }[] {
  // vlna 25 kolo 4: jen kóty „?“ (R23) = ℹ K POTVRZENÍ, ne ⚠ PRACOVNÍ (cad/drawing-confirm.ts)
  return [...(g.check.state === "ok" ? [{ code: "drawing.output-verified" as const, args: [g.check.line] }] : []), { code: outStateCode(g.state), args: [outStateLine(g.state, stateText(g.state))] }];
}
