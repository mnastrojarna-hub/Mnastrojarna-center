/**
 * Přesnost a předání (vlna 25, kap. 4c.3–4c.5 a 4d plánu; R23, R24, A11, A21, A22) – jedna obsluha pro konzoli, CLI,
 * HTTP, `window.mcad.run`, MCP i řádek JSON {"cmd": …}:
 *
 *  - `kóta aN odhad|doplní zákazník|odvozeno|zadal uživatel|změna|zrušit|zdroj`, `kóty zdroje` – zdroj každé kóty (cad/dim-source.ts);
 *  - `překreslit "předloha"` / `vymodelovat podle "předloha"` – zakázka, předloha, soupis; po vymodelování kontrolní
 *    výkres a protokol 1 : 1 (R12) s rozdílem proti minulému protokolu a radou opravy přes strom (`upravit "prvek" …`);
 *  - `výkres z modelu` – list s pohledy, řezem, osami, Chytrými kótami s obecnými tolerancemi a vazbou na revizi modelu (A11);
 *  - `předat ["zpráva"]` – protokol tří shod (model = výkres = originál), zdroje kót, otevřené body a stav HOTOVO /
 *    K POTVRZENÍ / BLOKOVÁNO; zpráva se zakázanou frází („zkontrolujte si to“) nebo s tvrzením bez zeleného protokolu = ✗.
 *
 * Složené příkazy spouští stávající příkazy (předloha, výkres, zakázka) jako podpříkazy na svém řádku – žádná druhá kopie
 * jejich logiky (stejně jako `přepočítat vše` v engine/outputs-ops.ts).
 */
import { askLabel } from "../../w25msg3/unknown-label";
import { activeJob } from "../../job";
import { tr } from "../../i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc, FeatureStatus } from "../../types";
import { CodedError } from "../codes";
import { kv } from "../kv";
import { docKeyOf, runOf } from "../run-doc";
import { verdictsOf } from "../agent-state";
import { runEngineOp } from "./registry";
import { deliverOutputs } from "../../handover-outputs";
import { lastShareLink } from "../share-out";
import { coded, sayKv, type OpCtx, type OpHandler } from "./util";
import type { HandoverCmd } from "../../handover-parse";
import { briefForDeliver, briefOp } from "../../w25gui/brief-op"; // vlna 25 kolo 4 (A21): zadání a rozměry doplněné agentem
import { briefLines } from "../../w25gui/brief-check";
import { qLabel, consentOk, dimKey, dimRowLine, dimRows, dimSourcesOf, featureFix, handoverState, isDimAnn, markQ, pendingDims, stateName, withDimSource, type DimRow, type DimSrcEntry, type SheetDims } from "../../dim-source";
import { annIndexOf, annMaxNo } from "../../w25e/ann-ids";
import { clearPart, markPart, partLabel, partName } from "../../w25a21e/dim-part";
import { quiet } from "../../w28hlaseni/quiet"; // vlna 25 kolo 8 (a21e): „?“ jen u části kóty

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");

/** podpříkaz (stávající textový příkaz) na řádku tohoto příkazu; vrací záznamy, které zapsal */
async function sub(ctx: OpCtx, text: string): Promise<{ ok: boolean; codes: string[]; texts: string[]; errors: string[] }> {
  const { parseAgentText } = await import("../../agent");
  const prog = parseAgentText(text);
  if (prog.errors.length) throw new Error(prog.errors.map((e) => e.message).join("; "));
  const line = ctx.line;
  const kind = ctx.kind;
  const from = ctx.report.entries.length;
  let ok = true;
  try {
    for (const op of prog.ops) await runEngineOp({ ...op, line } as typeof op, ctx);
  } catch (e) {
    ok = false;
    const x = (await import("../../w25fronta18/sub-error")).subErrorEntry(text, e); // kolo 18: CodedError pod vlastním kódem
    coded(ctx, x.code, x.init);
  } finally {
    ctx.line = line;
    ctx.kind = kind;
  }
  const fresh = ctx.report.entries.slice(from);
  const bad = fresh.filter((e) => e.level === "error" || e.level === "warn");
  return { ok: ok && !fresh.some((e) => e.level === "error"), codes: bad.map((e) => e.code ?? e.level), texts: fresh.map((e) => e.text), errors: fresh.filter((e) => e.level === "error").map((e) => e.text) };
}

/** první číslo za Ø v popisu díry („6× Ø10 skrz“ → 10) */
const calloutValue = (a: Extract<DrawingAnnotation, { type: "callout" }>): number | undefined => {
  const m = /Ø\s*(\d+(?:[.,]\d+)?)/.exec((a.lines[0] ?? "").replace(/\?/g, ""));
  return m ? Number(m[1].replace(",", ".")) : undefined;
};

/** listy dokumentu s hodnotami kót z geometrie (jádro hostitele); Chytré kóty se sloučí do poznámek jako `výkres stav` */
async function sheetsOf(ctx: OpCtx, only?: number): Promise<{ doc: CadDoc; sheets: SheetDims[]; detached: string[] }> {
  const r = runOf(ctx);
  let doc = r.doc;
  const [{ sheetMeta, sheetOptions, mergeSmart }, { dimValue, annLabel }, { modelId }, { controlSheetOf }] = await Promise.all([import("../../drawing-agent"), import("../../drawing-marks"), import("../../doc-outputs"), import("../../reference/print")]);
  const sheets: SheetDims[] = [];
  const detached: string[] = [];
  const list = doc.drawings ?? [];
  const ctl = controlSheetOf(doc)?.id;
  const mid = doc.kind !== "draft" ? modelId(doc) : null;
  for (let i = 0; i < list.length; i++) {
    if (only !== undefined && i !== only) continue;
    let s: DrawingDoc = list[i];
    const o = sheetOptions(s);
    const res = (await ctx.host.kernel.drawing(doc, sheetMeta(doc, s, i) as never, o as never)) as unknown as import("../../drawing").DrawingResult & { smart?: unknown };
    const off = !!(mid && s.basis && s.basis.sig !== mid.sig);
    // list ze starší revize modelu se jen čte (VAZBA ODPOJENA) – Chytré kóty do něj zapíše až `výkres přepočítat`
    if (!off && o.dimensions === "smart" && res.smart) {
      const m = mergeSmart(s.annotations, o, res.smart as never, false, res.views);
      if (m) {
        s = { ...s, options: { ...o, smartGen: m.gen } as unknown as Record<string, unknown>, annotations: m.annotations };
        const drawings = [...(doc.drawings ?? [])];
        drawings[i] = s;
        doc = { ...doc, drawings };
      }
    }
    if (off && s.basis && mid) detached.push(tr("list „{0}“: VAZBA NA MODEL ODPOJENA – list je z revize {1}, model je {2}; výkres přepočítat", s.name, s.basis.rev, mid.rev));
    const views = res.views;
    sheets.push({
      id: s.id,
      name: s.name,
      anns: s.annotations,
      control: s.id === ctl,
      value: (a) => (a.type === "dim" ? dimValue(views, a) : a.type === "callout" ? calloutValue(a) : undefined),
      label: (a) => annLabel(views, a, res),
    });
  }
  if (doc !== r.doc) {
    r.doc = doc;
    r.changed = true;
  }
  return { doc, sheets, detached };
}

/* ───────────────────────── kóta aN … ───────────────────────── */

async function dimSrcCmd(ctx: OpCtx, cmd: Extract<HandoverCmd, { op: "dimsrc" }>["cmd"]): Promise<void> {
  const r = runOf(ctx);
  if (!r.doc.drawings?.length) throw new Error(tr("dokument nemá výkres – kóty mají zdroj až na listu (výkres z modelu, překreslit \"předloha\")"));
  const { activeSheetIndex, splitSuffix } = await import("../../drawing-agent");
  const { onPlace } = await import("../../reference/protocol");
  if (cmd.op === "show" && !cmd.ann) {
    const { doc, sheets } = await sheetsOf(ctx);
    const rows = dimRows(doc, sheets, onPlace);
    const multi = sheets.length > 1;
    const n = (f: (x: DimRow) => boolean) => rows.filter(f).length;
    sayKv(ctx, kv([["dims", rows.length], ["orig", n((x) => x.src === "orig")], ["model", n((x) => x.src === "model")], ["estimate", n((x) => x.status === "estimate")], ["customer", n((x) => x.status === "customer")], ["change", n((x) => x.status === "change")], ["unjustified", n((x) => x.status === "unjustified" || x.status === "unmarked")]]),
      tr("Zdroje kót ({0}): originál {1} · model {2} · odvozeno {3} · zadal uživatel {4} · odhad {5} · doplní zákazník {6} · záměrná změna {7} · NEZDŮVODNĚNÉ {8}", rows.length, n((x) => x.src === "orig"), n((x) => x.src === "model"), n((x) => x.src === "derived"), n((x) => x.src === "user"), n((x) => x.status === "estimate"), n((x) => x.status === "customer"), n((x) => x.status === "change"), n((x) => x.status === "unjustified" || x.status === "unmarked")),
      ...rows.map((x) => dimRowLine(x, multi)));
    await reportUnjustified(ctx, rows);
    return;
  }
  const annId = cmd.ann as string;
  const idx = activeSheetIndex(r.doc);
  const { doc, sheets } = await sheetsOf(ctx, idx);
  const sh = sheets[0];
  const a = sh.anns[annIndexOf(sh.anns, annId)]; // vlna 25 kolo 5: stálá id kót (cad/w25e/ann-ids.ts)
  if (!a || !isDimAnn(a)) throw new Error(tr("{0} na listu „{1}“ není kóta ani popis – id kót vypíše výkres stav (a1…a{2})", annId, sh.name, annMaxNo(sh.anns)));
  const key = dimKey(sh.id, a);
  if (cmd.op === "show") {
    const row = dimRows(doc, [sh], onPlace).find((x) => x.key === key)!;
    sayKv(ctx, kv([["dim", cmd.ann], ["src", row.src ?? "none"], ["status", row.status]]), dimRowLine(row, false).trim());
    return;
  }
  const value = sh.value(a);
  const label = sh.label(a).replace(/\?/g, "");
  const now = new Date(ctx.host.now ? ctx.host.now() : Date.now()).toISOString();
  let entry: DimSrcEntry | null = null;
  if (cmd.op === "set") {
    if (cmd.src === "estimate" && !consentOk(cmd.note)) throw new CodedError("dim.estimate-consent", [cmd.ann, label]);
    if (cmd.src === "change") {
      if (value === undefined || Math.abs(value - cmd.to!) > 0.005 + 1e-9) {
        const hint = value !== undefined ? featureFix(doc, value, cmd.to!, /Ø/.test(label)) : null;
        throw new CodedError("dim.change-mismatch", [cmd.ann, fmt(cmd.to!), value === undefined ? "—" : fmt(value), hint ?? tr("upravit \"prvek\" parametr=hodnota")]);
      }
    }
    entry = { src: cmd.src, note: cmd.note, label: cmd.part ? partLabel(label, cmd.part) : cmd.src === "estimate" || cmd.src === "customer" ? qLabel(label) : label, at: now, ...(value !== undefined ? { value } : {}), ...(cmd.from !== undefined ? { from: cmd.from, to: cmd.to } : {}), ...(cmd.part ? { part: cmd.part } : {}) };
  }
  const q = entry?.src === "estimate" || entry?.src === "customer";
  // vlna 25 kolo 8 (a21e): „?“ jen u části kóty (tolerance / ⌖) – hodnota zůstává bez otazníku; zrušení smaže obojí
  const marked = entry?.part ? markPart(markQ(clearPart(a), false, splitSuffix), entry.part, true) : markQ(clearPart(a), q, splitSuffix);
  const drawings = [...(doc.drawings ?? [])];
  const sidx = drawings.findIndex((s) => s.id === sh.id);
  drawings[sidx] = { ...drawings[sidx], annotations: drawings[sidx].annotations.map((x) => (x.id === a.id ? marked : x)) };
  // vlna 26: „?“ / „(poloha?)“ text prodlouží – popis u kraje listu pak sahal přes rám; odsune se jako po `výkres tolerance`
  let movedTxt = "";
  if (marked !== a && q && ctx.host.kernel.drawing) {
    const { sheetMeta, sheetOptions } = await import("../../drawing-agent");
    const { movedText, othersText, relayoutEdited } = await import("../../w25drwm16/tol-relayout");
    const s = drawings[sidx];
    const o = sheetOptions(s);
    const base = (await ctx.host.kernel.drawing(doc, sheetMeta(doc, s, sidx) as never, o as never)) as unknown as import("../../drawing").DrawingResult;
    const m = relayoutEdited(base, s.annotations, a.id, o);
    if (m.moved || m.others) {
      drawings[sidx] = { ...s, annotations: m.anns };
      movedTxt = (m.moved ? " · " + movedText(m.moved) : "") + othersText(m.others);
    }
  }
  r.doc = withDimSource({ ...doc, drawings }, key, entry);
  r.changed = true;
  const pend = pendingDims(r.doc).length; // vlna 25 kolo 5: jen kóty, které na listu jsou
  const what = !entry
    ? tr("✓ {0} {1}: zapsaný zdroj zrušen – zdroj se určí z předlohy / modelu (kóty zdroje)", cmd.ann, label)
    : entry.src === "estimate"
      ? tr("✓ {0} {1} – odhad se souhlasem „{2}“; na výkresu s „?“ a v tabulce kót k potvrzení – výkres K POTVRZENÍ, nikdy HOTOVO (R23)", cmd.ann, entry.label!, entry.note)
      : entry.src === "customer" && entry.part
        ? tr("✓ {0} {1} – {2} dodá zákazník (rozměr zůstává bez „?“); na výkresu s „?“ a v tabulce kót k potvrzení – výkres K POTVRZENÍ (R23)", cmd.ann, entry.label!, partName(entry.part))
      : entry.src === "customer"
        ? tr("✓ {0} {1} – rozměr dodá zákazník; na výkresu s „?“ a v tabulce kót k potvrzení – výkres K POTVRZENÍ (R23)", cmd.ann, entry.label!)
        : entry.src === "change"
          ? tr("✓ {0} {1} – ZÁMĚRNÁ ZMĚNA {2} → {3} ({4})", cmd.ann, label, fmt(entry.from!), fmt(entry.to!), entry.note)
          : tr("✓ {0} {1} – zdroj: {2} ({3})", cmd.ann, label, entry.src === "derived" ? tr("odvozeno") : tr("zadal uživatel"), entry.note);
  sayKv(ctx, kv([["dim", cmd.ann], ["src", entry?.src ?? "none"], ["pending", pend]]), what + movedTxt);
}

/** ⚠ za každou NEZDŮVODNĚNOU kótu (nejvýš 6 řádků, zbytek počtem) */
async function reportUnjustified(ctx: OpCtx, rows: readonly DimRow[]): Promise<void> {
  // vlna 25 kolo 11 (msg3): tytéž argumenty jako body předání (w25msg3/open-unjustified.ts)
  for (const args of (await import("../../w25msg3/open-unjustified")).unjustifiedArgs(rows)) coded(ctx, "dim.unjustified", { args });
}

/* ───────────────────────── překreslit / vymodelovat podle ───────────────────────── */

const baseName = (f: string) => f.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");

/** rada pro neshodu, která není kóta: razítko, materiál, kusovník – příkazem výkresu, ne kreslením */
function nonDimFix(row: { kind: string; value: string }): string | null {
  const v = row.value.replace(/"/g, "'");
  if (row.kind === "title") return tr("výkres razítko … =\"{0}\" (pole razítka podle předlohy)", v);
  if (row.kind === "bom") return tr("materiál a název dílu podle předlohy (materiál …, výkres razítko název=\"…\"), kusovník se přepočítá");
  return null;
}

async function redraw(ctx: OpCtx, cmd: Extract<HandoverCmd, { op: "redraw" }>): Promise<void> {
  const r = runOf(ctx);
  const head = cmd.drawing ? "překreslit" : "vymodelovat podle";
  if (!activeJob(r.doc)) await sub(ctx, `zakázka začít ${cmd.drawing ? "překreslení" : "model"} "${baseName(cmd.file).replace(/"/g, "")}"`);
  if (runOf(ctx).doc.reference?.name !== cmd.file) {
    await sub(ctx, `předloha "${cmd.file}"`);
    // rozpor uvnitř předlohy (kusovník × razítko) hlásí načtení jako ✗, ale předloha je připojená – rozhoduje, zda je v dokumentu
    if (!runOf(ctx).doc.reference) {
      // kolo 19 (N19-18): chybějící soubor, nepodporovaný formát a PDF bez pdf.js už má řádek výše jedinou chybu s radou –
      // žádné druhé ✗ „připojte soubor“ (u host.app-only by bylo v rozporu: připojení funkci prohlížeče nezpřístupní)
      const { refInputIssue } = await import("../../w25vstup19/reference-input");
      const { inputFile } = await import("./reference");
      if (refInputIssue(cmd.file, await inputFile(ctx.host.inputs, cmd.file), ctx.host.inputs.list(), !!ctx.host.pdfjs)) return;
      throw new Error(tr("{0}: předlohu „{1}“ se nepodařilo přečíst (důvod v řádku výše) – opravte nebo vyměňte soubor a zopakujte {0} \"{1}\"", head, cmd.file));
    }
  }
  if (!runOf(ctx).doc.refList?.items?.length) await sub(ctx, "předloha soupis");
  const doc = runOf(ctx).doc;
  const items = doc.refList?.items ?? [];
  const dims = items.filter((x) => x.kind === "dim");
  if (!doc.features.length) {
    sayKv(ctx, kv([["step", "model"], ["items", items.length], ["dims", dims.length]]),
      tr("{0} „{1}“ – krok 1/3 hotov: předloha načtena, soupis {2} položek (kót {3}).", head, cmd.file, items.length, dims.length),
      tr("Další krok: vymodeluj díl nativními prvky MCADu podle kót soupisu: {0}", dims.slice(0, 24).map((x) => `${x.id} ${x.value}`).join(" · ") + (dims.length > 24 ? " …" : "")),
      tr("Rozměr, který předloha nemá: zeptej se uživatele (R23) – odhad jen se souhlasem (kóta aN odhad \"souhlas: kdo, kdy\"), nebo kóta aN doplní zákazník; nikdy skrytý odhad."),
      tr("Pak znovu: {0} \"{1}\" – MCAD dokótuje tytéž kóty na tatáž místa a porovná kótu po kótě.", head, cmd.file));
    return;
  }
  const prev = doc.refList?.protocol;
  if (cmd.drawing) {
    await sub(ctx, "předloha kontrolní výkres");
    await sub(ctx, "předloha protokol");
  } else await sub(ctx, "předloha kontrola kót");
  const now = runOf(ctx).doc.refList?.protocol;
  const lines: string[] = [];
  if (cmd.drawing && now) {
    // kap. 4c.5: co se od minulého protokolu změnilo (oprava, která rozbije jinou kótu, je hned vidět)
    if (prev) {
      const old = new Map(prev.rows.map((x) => [x.id, x.status]));
      const changed = now.rows.filter((x) => old.has(x.id) && old.get(x.id) !== x.status);
      lines.push(changed.length ? tr("Změna proti minulému protokolu ({0}): {1}", changed.length, changed.map((x) => `${x.id} ${x.value}: ${old.get(x.id)} → ${x.status}`).join(" · ")) : tr("Změna proti minulému protokolu: žádná"));
    }
    for (const row of now.rows.filter((x) => x.status === "mismatch").slice(0, 8)) {
      const want = parseFloat(String(row.value).replace(/^[^0-9-]*/, "").replace(",", "."));
      const have = parseFloat(String(row.actual ?? "").replace(/^[^0-9-]*/, "").replace(",", "."));
      const fix = row.kind !== "dim" ? nonDimFix(row) : Number.isFinite(want) && Number.isFinite(have) ? featureFix(runOf(ctx).doc, have, want, /Ø/.test(row.value)) : null;
      lines.push(row.kind === "dim"
        ? tr("  oprava {0} ({1} ≠ {2}): {3} – uprav prvek ve stromu, nekresli znovu; pak {4} \"{5}\"", row.id, row.actual ?? "—", row.value, fix ?? tr("upravit \"prvek\" parametr=hodnota"), head, cmd.file)
        : tr("  oprava {0} ({1} ≠ {2}): {3}; pak {4} \"{5}\"", row.id, row.actual ?? "—", row.value, fix ?? tr("údaj převezmi z předlohy na výrobní list"), head, cmd.file));
    }
  }
  sayKv(ctx, kv([["step", cmd.drawing ? "protocol" : "dims"], ["match", now?.counts.match ?? 0], ["mismatch", now?.counts.mismatch ?? 0], ["missing", now?.counts.missing ?? 0]]),
    tr("{0} „{1}“ – {2}", head, cmd.file, cmd.drawing ? tr("kontrolní výkres a protokol 1 : 1 hotovy (viz výše)") : tr("kontrola kót modelu proti předloze hotova (viz výše)")), ...lines,
    tr("Další krok: kóty, které předloha nemá, zdůvodni (kóty zdroje), pak předat – výsledek předává protokol MCADu (R24)."));
}

/* ───────────────────────── výkres z modelu (A11) ───────────────────────── */

async function fromModel(ctx: OpCtx, cmd: Extract<HandoverCmd, { op: "fromModel" }>): Promise<void> {
  const r = runOf(ctx);
  if (r.doc.kind === "draft" || r.doc.kind === "assembly") throw new Error(tr("výkres z modelu: jen díl – sestava má vlastní list (výkres A3 …, výkres kusovník ano)"));
  if (!r.doc.features.length) throw new Error(tr("výkres z modelu: model je prázdný – nejdřív vymodelujte díl"));
  // kontrolní výkres předlohy (R12) je příloha protokolu – výrobní list z modelu vzniká vedle něj, nikdy přes něj
  const [{ activeSheet, activeSheetIndex }, { isControlSheet }] = await Promise.all([import("../../drawing-agent"), import("../../reference/print")]);
  const d0 = r.doc;
  if (d0.drawings?.length && isControlSheet(d0, d0.drawings[activeSheetIndex(d0)])) {
    const other = d0.drawings.find((s) => !isControlSheet(d0, s));
    if (other) activeSheet.set(other.id);
    else if (!(await sub(ctx, `výkres nový "${tr("Výrobní výkres").replace(/"/g, "")}"`)).ok) throw new Error(tr("výkres z modelu: nový výrobní výkres se nepodařilo založit"));
  }
  const rot = r.doc.features.some((f) => f.type === "cylinder" || f.type === "revolve" || f.type === "tube");
  const section = cmd.section ?? rot;
  // kolo 18 (fronta, AG1-04): řez osou rotačního prvku / středem tělesa, ne vždy Y = 0 (dřív ✗ drawing.section-miss a STOP)
  const pick = section ? (await import("../../w25fronta18/section-pick")).pickSection(r.doc.features, (await ctx.host.kernel.build(r.doc).catch((bug0) => quiet(bug0, "handover.pick", null)))?.metrics?.bbox) : null;
  const parts = [`výkres ${cmd.sheet ?? "A3"} pohledy přední,horní${rot ? "" : ",levý"}`, section ? (pick ? (await import("../../w25fronta18/section-pick")).sectionPart(pick) : "řez XZ") : "řez ne", "osy ano"];
  // vlna 26 (V26-10): bez zadaného formátu a řezu volí list `výkres auto` (pohledy, nejmenší formát, měřítko, řez, detaily, drsnost)
  const auto = cmd.sheet === undefined && cmd.section === undefined;
  if (auto) {
    // díra, která těleso nezměnila (druhá na stejném místě): řez s jedním Ø by ji zamlčel – list z rozporného modelu nevzniká
    const dead = deadHole(r.doc, (await ctx.host.kernel.build(r.doc).catch((bug0) => quiet(bug0, "handover.dead", null)))?.status);
    if (dead) throw new Error(tr("výkres z modelu: díra „{0}“ těleso nezměnila (druhá díra na stejném místě nebo mimo díl) – smažte ji nebo opravte polohu, výkres by neodpovídal modelu", dead));
  }
  // obecná tolerance určená v dílu (`tolerance obecná ISO 2768-fH`) platí i pro list; bez ní běžná třída mK
  const general = r.doc.mbd?.general?.tol?.trim() || "ISO 2768-mK";
  const steps = auto ? ["výkres auto", `výkres nepředepsané ${general}`, "výkres stav"] : [parts.join(" "), `výkres nepředepsané ${general}`, "výkres dokótovat", "výkres stav"];
  for (const s of steps) {
    const x = await sub(ctx, s);
    // číslo výkresu a kreslil zadání zakázky nenese: výrobní list z modelu se jimi nezastaví (jako dřív), `výkres auto` ano
    if (s === "výkres auto" && x.ok) {
      const q = runOf(ctx);
      const last = activeSheetIndex(q.doc); // vlna 27: list, na který `výkres auto` psal – ne poslední (ten může být kontrolní)
      q.doc = { ...q.doc, drawings: q.doc.drawings?.map((w, i) => (i === last ? { ...w, options: { ...w.options, askTitle: false } } : w)) };
    }
    if (!x.ok) throw new Error(tr("výkres z modelu: krok „{0}“ selhal – oprav model nebo zadání podle hlášky výše", s));
  }
  const { modelId } = await import("../../doc-outputs");
  const d = runOf(ctx).doc;
  const s = d.drawings?.[activeSheetIndex(d)];
  const mid = modelId(d);
  const cut = auto ? !!(s?.options as { section?: unknown } | undefined)?.section : section;
  sayKv(ctx, kv([["sheet", s?.name ?? "-"], ["rev", mid.rev], ["section", cut ? 1 : 0]]),
    tr("✓ výkres z modelu: list „{0}“ – pohledy, {1}osy, Chytré kóty z geometrie modelu, obecné tolerance {3}; vazba na model revize {2}", s?.name ?? "—", cut ? tr("řez, ") : "", mid.rev, general),
    tr("Po změně modelu (upravit \"prvek\" …): výkres přepočítat – kóty, pohledy i PDF dostanou nové hodnoty; list ze starší revize je VAZBA NA MODEL ODPOJENA (předat ho nevydá). Funkční rozměry: funkční … a výkres tolerance aN H7."));
}

/* ───────────────────────── předat (R24) ───────────────────────── */

/** název díry, která těleso nezměnila (vlna 26) – model tvrdí víc děr, než jich díl má */
const deadHole = (doc: CadDoc, status: readonly FeatureStatus[] | undefined): string | undefined =>
  doc.features.find((f) => f.type === "hole" && !f.suppressed && status?.find((x) => x.id === f.id)?.effect?.level === "none")?.name;

async function deliver(ctx: OpCtx, cmd: Extract<HandoverCmd, { op: "deliver" }>): Promise<void> {
  // vlna 25 kolo 8 (r24s): volný text předání je jen poznámka – do předávací zprávy MCADu se nedostane (w25h/handover-message.ts)
  if (cmd.msg) (await import("../../w25h/handover-message")).noteIgnored(ctx);
  const r = runOf(ctx);
  const hv = await import("../../w25verd17/held"); // kolo 17 (verd, AG17-01): body předání minulého `předat` neplatí – spočítají se znovu
  r.doc = hv.withHeld(r.doc, []);
  // vlna 25 kolo 6: BLOKOVÁNO trvá v zakázce, dokud ho agent nezmění (předat blokováno "jiný" / předat odblokovat)
  const blocked = await (await import("../../w25replay/blocked-deliver")).deliverBlocked(ctx, cmd);
  const doc0 = r.doc;
  const hasSheets = !!doc0.drawings?.length;
  // R19 / R21: list(y) přečtené zpět a stav výstupu – stejná brána jako export
  const { onPlace } = await import("../../reference/protocol");
  const { refState } = await import("../../reference/gate");
  const { docOpenPoints } = await import("../../drawing-openpoints");
  const { doc, sheets, detached } = hasSheets ? await sheetsOf(ctx) : { doc: runOf(ctx).doc, sheets: [] as SheetDims[], detached: [] as string[] };
  const pend = await prov0().then((p) => p.pendingOf(ctx));
  // A21 (kolo 4): rozměry modelu a výkresu proti zadání v deníku a předloze – bez zdroje = K POTVRZENÍ
  const brief = await briefForDeliver(doc, dimRows(doc, sheets, onPlace), pend, sheets.some((x) => !x.control), ctx.host.kernel);
  if (brief) brief.verdict = (await import("../../w25msg/msg-truth")).withoutQuestioned(brief.verdict, brief.rows); // kolo 9 (msg): zástupná hodnota s otázkou jen jednou
  // kolo 17 (verd, AG17-01): body K POTVRZENÍ (A21) platí i pro soubory výstupu – PRACOVNÍ, STEP s R23; brána je vidí
  const held = hv.heldFromOpen(brief?.verdict.open ?? []);
  if (held.length) r.doc = hv.withHeld(r.doc, held);
  const gateOpen: string[] = [];
  const gateErrors: string[] = [];
  if (hasSheets) {
    const g = await sub(ctx, "výkres ověřit výstup pdf dokument");
    gateErrors.push(...g.errors);
    const { workingOpenList } = await import("../../w25k17z/working-open"); // kolo 17a: i v DE (ARBEITSSTAND)
    for (const t of g.texts) gateOpen.push(...(workingOpenList(held.reduce((a, x) => a.split(x).join(""), t)) ?? []).filter((x) => !hv.isHeldPoint(x))); // kolo 17 (verd): bod A21 je v open jednou (z brief.verdict.open)
    // vlna 26 (V26-05): návrh drsnosti „Ra 1,6?“ je bod K POTVRZENÍ přímo z listu – text stavu výstupu je v každém jazyce jiný
    gateOpen.push(...(await import("../../w26vykres/proposals")).proposalPoints(r.doc));
    if (g.codes.includes("drawing.output-mismatch")) gateOpen.push(tr("soubor výkresu přečtený zpět neodpovídá listu (R19)"));
  }
  const rows = brief?.rows ?? dimRows(doc, sheets, onPlace);
  const ref = refState(doc);
  const pc = doc.refList?.protocol?.counts;
  const v = verdictsOf(ctx.report.finish(), doc, activeJob(doc));
  // platnost tělesa: v půli běhu souhrn dílů ještě není – postaví se teď (stejné jádro jako kontrola)
  let solid: string = v.solid;
  const deadOpen: string[] = [];
  if ((doc.kind ?? "part") === "part" && doc.features.length) {
    const b = await ctx.host.kernel.build(doc).catch((bug0) => quiet(bug0, "handover.b", null));
    const dead = deadHole(doc, b?.status);
    if (dead) deadOpen.push(tr("díra „{0}“ těleso nezměnila (druhá díra na stejném místě nebo mimo díl) – smažte ji nebo opravte polohu", dead));
    solid = !b?.metrics ? "invalid" : b.metrics.valid === true ? "valid" : b.metrics.valid === false ? "invalid" : "unchecked";
  }
  // původ (4a.3, A10): stejný štítek jako na výstupech – deník zakázky se přehraje v čisté relaci (≤ 400 řádků sám);
  // výstup bez štítku NATIVNÍ se nepřijímá, proto S IMPORTEM / NEOVĚŘENO je otevřený bod a předání nikdy HOTOVO
  const prov = await prov0();
  const { originLabel } = await import("../../provenance");
  const og = await prov.ensureProof(ctx.host, ctx.ws, doc0, pend);
  const originOpen =
    og.kind === "native"
      ? []
      : [og.kind === "imported"
          ? tr("původ {0} – výstup bez štítku NATIVNÍ se nepřijímá: postav díl nativními příkazy v zakázce, nebo BLOKOVÁNO a nahlas", originLabel(og))
          : tr("původ {0} – výstup bez štítku NATIVNÍ se nepřijímá: {1}", originLabel(og), og.reasons.join("; ") || tr("deník nepřehrán (zakázka ověřit)"))];
  // BD28-08: díl předávaný bez výkresu musí mít na modelu všechno; předání s výkresem se tohle netýká
  const bareOpen = (doc.kind ?? "part") === "part" && doc.features.length && (cmd.out?.bare || (!hasSheets && doc.mbd?.on)) ? await (await import("../../w28bezvykresu/check-deliver")).bareOpenPoints(ctx) : [];
  // chyby počítá jen brána předání (podpříkaz výše), ne dřívější řádky skriptu
  const errors = gateErrors.length;
  // vlna 25 kolo 4 (hook2): druhá linie proti obejití – CAD / výkres ve výstupní složce bez záznamu MCADu (w25hook2/handover-scan.ts)
  const foreignOpen = (await import("../../w25hook2/handover-scan")).foreignOpenPoints(ctx);
  // vlna 25 kolo 10 (r24z, V9-3): název dílu a poznámka od agenta projdou detektorem žádostí – zachycené do zprávy nejdou
  const agentText = (await import("../../w25r24z/handover-agent-text")).deliverAgentText(ctx, doc.name, cmd.msg, cmd.blocked ?? null, (await import("../../w25r24y/doc-texts")).flagDocTexts(ctx, doc)); // kolo 11 (r24y): i texty výkresu a materiál
  // kolo 18 (rollback.ts): model s vráceným posuvníkem stromu není úplný – otevřený bod = BLOKOVÁNO, dokud strom na konec
  const rollOpen = (await import("../../rollback")).rollOpenPoint(doc);
  const open = [...new Set([...(blocked ? [(await import("../../w25e/deliver-blocked")).blockedOpenPoint(blocked)] : []), ...(rollOpen ? [rollOpen] : []), ...agentText.open, ...gateOpen, ...gateErrors, ...deadOpen, ...bareOpen, ...(hasSheets ? [] : await docOpenPoints(doc)), ...(await (await import("../../w26pohyb/part-open")).partOpenPoints(doc, (n, w) => ctx.ws.findPart(n, w))), ...originOpen, ...foreignOpen, ...(brief?.verdict.open ?? [])])];
  // kolo 18 (pravda, SOUHRA-honest-path): hustota bez zdroje (stav dílu, ne ⚠ běhu) je bodem K POTVRZENÍ už tady (PDF PRACOVNÍ)
  const runWarn = (await import("../../w25pravda18/run-warn")).stateWarnOpen(doc, open);
  if (runWarn.length) {
    open.push(...runWarn);
    r.doc = hv.withHeld(r.doc, [...held, ...runWarn]);
  }
  // kolo 19 (pravda, N19-14): `předat step` nevydá soubor dílu nad 400 ploch bez přesné kontroly souboru (w25pravda19/file-exact.ts)
  if (cmd.out?.step) open.push(...(await (await import("../../w25pravda19/file-exact")).stepHandoverOpen(ctx.host.kernel, ctx.ws, docKeyOf(ctx), doc)));
  const hs = handoverState({ rows, ref: { ...ref, ...(pc ? { counts: pc } : {}) }, open, errors, solid: solid as typeof v.solid, detached, ...((brief?.verdict.pending ?? 0) + runWarn.length ? { added: (brief?.verdict.pending ?? 0) + runWarn.length } : {}) });
  let state = blocked ? "blokovano" : hs.state; // vlna 25 kolo 5: předat blokováno "důvod"
  const counts = hs.counts;
  if (brief?.verdict.mismatch.length) counts.mismatch += brief.verdict.mismatch.length; // kolo 5 (A21): výslovně zadaný rozměr jinak = NESHODA
  const av = await import("../../w25verd17/amend-revision"); // kolo 17 (verd, AG17-08): provedený doplněk = ZMĚNA a nová revize výkresu
  counts.change = av.changeCount(counts.change, brief?.changeSum);
  const job = activeJob(doc);
  const now = new Date(ctx.host.now ? ctx.host.now() : Date.now()).toISOString();
  const cur = dimSourcesOf(doc);
  r.doc = { ...doc, dimSources: { ...cur, handover: { at: now, state, counts, open: open.length + detached.length, ...(job ? { job: job.id } : {}) } } };
  r.changed = true;
  if (held.length || runWarn.length) r.doc = hv.withHeld(r.doc, [...held, ...runWarn]); // kolo 17 (verd, AG17-01); kolo 18 (pravda): i ⚠ běhu
  const revised = state !== "blokovano" ? av.amendRevision(r.doc, brief?.changeSum, now) : null;
  if (revised) r.doc = revised.doc;
  const multi = sheets.length > 1;
  const bad = rows.filter((x) => x.status !== "ok");
  // vlna 25 a15b (A21): výstupy předání (předat pdf step odkaz) – stávající příkazy, odkaz jen s úložištěm krátkých odkazů;
  // kolo 4 (A13 1–2): jeden odkaz (platný dřívější se použije), ověřený jako příjemce, QR na listu = tento odkaz
  // vlna 25 kolo 7 (qr, N1): každý QR na listu se dekóduje a ověří jako příjemce – i bez `odkaz` (w25g/sheet-qr-gate.ts)
  const qr = await (await import("../../w25g/handover-qr")).handoverQrGate(ctx, state, (t) => sub(ctx, t));
  const blockedBefore = state === "blokovano"; // kolo 17a (zbytky, bod 3): BLOKOVÁNO z jiného důvodu – QR se přeověří, ale ✗ qr-mismatch nepřidá
  if (!cmd.out?.link || blockedBefore) await qr.run(null);
  const outs = cmd.out ? await deliverOutputs(cmd.out, { state: qr.open.length ? "blokovano" : state, part: doc.kind === "assembly" || (doc.kind !== "draft" && doc.features.length > 0), sheets: hasSheets && !cmd.out.bare, store: await storeReady(ctx), sub: (t) => sub(ctx, t), lastUrl: () => lastShareLink()?.url ?? null, prev: await prevLink(doc), qr: await sheetQrOf(ctx), ...(cmd.out.link ? { gate: qr.run } : {}), days: (await import("../../w25msg/job-link")).jobLinkOf(doc)?.days }) : null;
  if (qr.open.length && blockedBefore) open.push(...qr.open.filter((x) => !open.includes(x))); // kolo 17a: neověřený QR je bod i u BLOKOVÁNO
  if (qr.open.length && state !== "blokovano") {
    state = "blokovano";
    open.push(...qr.open);
    const rr = runOf(ctx);
    rr.doc = { ...rr.doc, dimSources: { ...dimSourcesOf(rr.doc), handover: { at: now, state, counts, open: open.length + detached.length, ...(job ? { job: job.id } : {}) } } };
  }
  if (outs?.linkOk === false && state !== "blokovano") {
    // odkaz předání se u příjemce neotevře / ukazuje jiný stav → předání nesmí říct HOTOVO (J by řekla link=broken)
    state = "blokovano";
    open.push(tr("odkaz předání se jako příjemce neověřil – nepředávat; sdílet znovu a předat odkaz"));
    const rr = runOf(ctx);
    rr.doc = { ...rr.doc, dimSources: { ...dimSourcesOf(rr.doc), handover: { at: now, state, counts, open: open.length + detached.length, ...(job ? { job: job.id } : {}) } } };
  }
  // vlna 25 kolo 10 (msg2, V9-10): vyžádaný PDF / STEP nevznikl (PDF bez výkresu, odmítnutý export) → předání není úplné.
  // Odkaz bez úložiště zůstává jen řádkem výstupů (K POTVRZENÍ jako dřív, w25a15b) – nic se nepředává chybně.
  if (outs?.blocking?.length && state !== "blokovano") {
    state = "blokovano";
    open.push(...outs.blocking.map((x) => tr("výstup předání nevznikl – {0}; oprav a předat znovu", x)));
    const rr = runOf(ctx);
    rr.doc = { ...rr.doc, dimSources: { ...dimSourcesOf(rr.doc), handover: { at: now, state, counts, open: open.length + detached.length, ...(job ? { job: job.id } : {}) } } };
  }
  // jeden záznam předání pro hlavičku J / P (provenance.ts `rememberHandover`, klíč zakázka|revize)
  {
    const [{ rememberHandover, outputOriginKey }, { modelRev }] = await Promise.all([import("../../provenance"), import("../result-key")]);
    rememberHandover(outputOriginKey(job?.id, modelRev(runOf(ctx).doc)), { state, origin: og.kind, link: outs?.url ? { url: outs.url, verified: outs.linkOk === true && !qr.open.length } : qr.link, at: now });
  }
  // vlna 25 kolo 11 (msg3): NEZDŮVODNĚNÉ kóty jsou bodem předání – výpis v běhu = zpráva = J (w25msg3/open-unjustified.ts)
  const listed = [...open, ...(await import("../../w25msg3/open-unjustified")).unjustifiedPoints(rows).filter((x) => !open.includes(x))];
  const L: string[] = [
    tr("PROTOKOL PŘEDÁNÍ (R24){0} – stav {1}", job ? ` · ${job.id}` : "", stateName(state)),
    tr("1) model = výkres: kót z modelu {0} z {1} (přepsaný text kóty = NEZDŮVODNĚNÁ, R13); platnost tělesa {2}", rows.filter((x) => x.src !== null).length, rows.length, solid),
    ref.need
      ? tr("2) výkres = originál (R12): SHODA {0} · NESHODA {1} · CHYBÍ {2} · NEČITELNÉ {3}{4}", pc?.match ?? 0, pc?.mismatch ?? 0, pc?.missing ?? 0, pc?.illegible ?? 0, ref.ok ? "" : tr(" – {0}", ref.why))
      : tr("2) výkres = originál: bez předlohy – originálem je model (kóty asociativní)"),
    tr("3) model = originál: {0}", ref.need ? (ref.ok && !counts.mismatch ? tr("plyne z 1) a 2)") : tr("neprokázáno – viz 2)")) : tr("plyne z 1)")),
    tr("Souhrn: SHODA {0} · NESHODA {1} · CHYBÍ {2} · NEČITELNÉ {3} · ODHAD {4} · ZMĚNA {5} · NEZDŮVODNĚNÉ {6}", counts.match, counts.mismatch, counts.missing, counts.illegible, counts.estimate, counts.change, counts.unjustified),
    tr("Původ: {0} ({1})", originLabel(og), og.kind),
    ...(brief ? briefLines(brief.verdict) : []),
    ...(revised?.lines ?? []),
    ...(bad.length ? [tr("Kóty mimo SHODA ({0}):", bad.length), ...bad.slice(0, 20).map((x) => dimRowLine(x, multi))] : []),
    ...detached.map((x) => `  ${x}`),
    ...(listed.length ? [tr("Otevřené body ({0}):", listed.length), ...listed.slice(0, 12).map((x, i) => `  ${i + 1}) ${x}`)] : []),
    ...(outs?.lines ?? []),
    // blokované předání nic neodesílá a odpojený list je už mezi otevřenými body – stejná věta podruhé by z protokolu vytlačila jiné; díl po exportu: soubory z tohoto předání jsou nové
    ...(state === "blokovano" ? [] : (await import("../../w28provazani/links")).outdatedLines(runOf(ctx).doc ?? doc)),
    ...qr.lines(),
    // vlna 25 kolo 7 (qr): výchozí údaje razítka z Nastavení firmy, které nikdo nepotvrdil (w25g/title-defaults.ts)
    ...(await import("../../w25g/title-defaults")).sheetDefaultsLines(doc),
    // vlna 25 kolo 8 (r24s): odpověď agenta = předávací zpráva MCADu (w25h/handover-message.ts)
    tr("Předávací zpráva: {0} – vypíše se na konci běhu; odpověz uživateli jí beze změny (R24)", "predani.txt"),
    state === "hotovo"
      ? tr("Předej jen: odkaz, stav HOTOVO a tento souhrn – nic nepřidávej.")
      : state === "k-potvrzeni"
        ? tr("Předej: odkaz, stav K POTVRZENÍ, tento souhrn a seznam kót k potvrzení zákazníkem – nikdy „hotovo“.")
        : tr("Neodevzdávej: oprav otevřené body v MCADu (upravit prvek ve stromu, výkres přepočítat, kóta aN …), pak předat znovu; co MCAD neumí, nahlas (mcad report) a uveď ID hlášení."),
  ];
  const hm = await import("../../w25h/handover-message");
  hm.sayHandover(ctx, kv([["state", state], ["match", counts.match], ["mismatch", counts.mismatch], ["missing", counts.missing], ["illegible", counts.illegible], ["estimate", counts.estimate], ["change", counts.change], ["unjustified", counts.unjustified], ...(brief ? ([["added", brief.verdict.added.length]] as [string, number][]) : []), ["open", listed.length + detached.length], ["origin", og.kind]]), agentText.scrub({
    mcadHandover: 1, state: state as "hotovo" | "k-potvrzeni" | "blokovano", doc: doc.name, ...(job ? { job: job.id } : {}), rev: (await import("../result-key")).modelRev(runOf(ctx).doc),
    counts: { match: counts.match, mismatch: counts.mismatch, missing: counts.missing, illegible: counts.illegible, estimate: counts.estimate, change: counts.change, unjustified: counts.unjustified },
    origin: og.kind, open: await hm.checkedOpen([...detached, ...listed], blocked), questions: rows.filter((x) => x.src === "estimate" || x.src === "customer").map((x) => ({ ann: x.ann, label: askLabel(x.label, x.src, cur.entries[x.key]?.part), ...(cur.entries[x.key]?.part ? { part: cur.entries[x.key]!.part } : {}) })), // kolo 8 souhra r24s × a21e: otázka jen na chybějící část kóty
    link: outs?.url ? { url: outs.url, verified: outs.linkOk === true && !qr.open.length } : qr.link && blockedBefore ? { ...qr.link, held: "blocked" as const } : (qr.link ?? null), ...(cmd.msg ? { note: true } : {}),
    ...(brief?.changes?.length ? { briefChanges: brief.changes } : {}), // kolo 10 (a21g, V9-7): oddíl Změny zadání
    ...(brief?.verdict.asks?.length ? { asks: brief.verdict.asks } : {}), // kolo 18 (pravda): otázky k hodnotám bez zdroje
    ...(outs?.missing?.length ? { missingOut: outs.missing } : {}),
    // vlna 25 kolo 9 (msg): skutečný odkaz i u BLOKOVÁNO / bez `odkaz`, výchozí údaje razítka (w25msg/msg-truth.ts)
    ...(await (await import("../../w25msg/msg-data")).msgExtras(ctx, runOf(ctx).doc, state, outs?.url ? true : !!qr.link)),
  }), L);
  await reportUnjustified(ctx, rows);
  if (brief?.verdict.mismatch.length) coded(ctx, "handover.brief-mismatch", { args: [brief.verdict.mismatch.slice(0, 3).join("; ")], ...(brief.briefs?.length ? { data: { briefs: brief.briefs } } : {}) }); // kolo 16 (hlas, HL16-7): zadání k reprodukci
  if (!blockedBefore) for (const x of qr.open) coded(ctx, "handover.qr-mismatch", { args: [x] }); // vlna 25 kolo 7 (qr, N1); kolo 17a: BLOKOVÁNO už bylo
  for (const x of detached) coded(ctx, "drawing.link-detached", { args: [x] });
  if (state === "k-potvrzeni") {
    if (counts.estimate + counts.missing > 0) coded(ctx, "handover.pending", { args: [counts.added ? tr("ODHAD {0}, CHYBÍ {1}, BEZ ZDROJE {2}", counts.estimate, counts.missing, counts.added) : tr("ODHAD {0}, CHYBÍ {1}", counts.estimate, counts.missing)] });
    else coded(ctx, "handover.unsourced", { args: [tr("BEZ ZDROJE {0}", counts.added ?? 0)] }); // A21: jen rozměry bez zdroje
  }
  else if (state === "blokovano") coded(ctx, "handover.blocked", { args: [open.length + detached.length + counts.unjustified + counts.mismatch, [...detached, ...open].slice(0, 3).join("; ") || blockWhy(counts, solid, ref)], ...(blocked ? { data: (await import("../../w25msg3/agent-block")).AGENT_BLOCK_DATA } : {}) }); // kolo 11 (msg3, Z4): BLOKOVÁNO agentem přísný režim nezastaví
  else coded(ctx, "handover.ready", { args: [tr("SHODA {0}", counts.match)] });
}

const prov0 = () => import("../provenance-replay");

/** poslední odkaz běhu na tento dokument a zda ukazuje starší stav (R20) – null = žádný nebo zneplatněný */
async function prevLink(doc: CadDoc): Promise<{ url: string; stale: string | null; store: boolean } | null> {
  const l = lastShareLink();
  if (!l || l.revoked || l.name !== doc.name) return null;
  const { shareStaleText } = await import("../../share-stale");
  return { url: l.url, stale: l.snap ? shareStaleText(l.snap, doc) : null, store: l.mode !== "link" };
}

/** QR kód aktivního listu (`výkres qr`, meta.qr) – předat odkaz ho sjednotí s odkazem předání */
async function sheetQrOf(ctx: OpCtx): Promise<() => { url: string; kind: string } | null> {
  const { activeSheetIndex } = await import("../../drawing-agent");
  return () => {
    const d = runOf(ctx).doc;
    if (!d.drawings?.length) return null;
    const q = (d.drawings[activeSheetIndex(d)]?.meta as { qr?: { url?: string; kind?: string } } | undefined)?.qr;
    return q?.url ? { url: q.url, kind: q.kind ?? "doc" } : null;
  };
}

/** úložiště krátkých odkazů je k dispozici (hostitel / CLI --share-store, prohlížeč) – jinak předat odkaz nevytvoří nic */
async function storeReady(ctx: OpCtx): Promise<boolean> {
  if (ctx.host.share?.store) return true;
  const { selfStoreBase, shareStoreConfigured } = await import("../../share");
  return shareStoreConfigured() || !!selfStoreBase();
}

/** proč je předání blokované, když žádný otevřený bod nemá text (nezdůvodněné kóty, neshoda, těleso, předloha) */
function blockWhy(c: { unjustified: number; mismatch: number; missing: number }, solid: string, ref: { need: boolean; ok: boolean; why?: string }): string {
  const w: string[] = [];
  if (c.unjustified) w.push(tr("NEZDŮVODNĚNÉ kóty {0} (kóty zdroje)", c.unjustified));
  if (c.mismatch) w.push(tr("NESHODA s originálem {0}", c.mismatch));
  if (solid === "invalid" || solid === "unchecked") w.push(tr("platnost tělesa {0}", solid));
  if (ref.need && !ref.ok) w.push(ref.why ?? tr("protokol předlohy chybí"));
  return w.join("; ") || tr("viz protokol výše");
}

export const handoverOp: OpHandler<"handover"> = async (op, ctx) => {
  const c = op.cmd;
  if (c.op === "dimsrc") return dimSrcCmd(ctx, c.cmd);
  if (c.op === "redraw") return redraw(ctx, c);
  if (c.op === "fromModel") return fromModel(ctx, c);
  if (c.op === "brief") return briefOp(ctx, c.text, c.amend);
  return deliver(ctx, c);
};
