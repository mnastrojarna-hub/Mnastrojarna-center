/**
 * `zakázka ověřit ["výstup"] ["deník"]` a `zakázka deník ["soubor"]` (EN `job verify` / `job journal`, DE `auftrag prüfen` /
 * `auftrag protokoll`) – doklad původu, vlna 25, kap. 4a.3 plánu (cad/provenance.ts, engine/provenance-replay.ts).
 *
 *  - `zakázka ověřit` = deník zakázky otevřeného dokumentu se přehraje v čisté relaci a porovná (geometrie, kóty listu);
 *    výsledek: `= Ln origin "<dokument>" verdict=native|imported|undetermined job= journal= geo= dims= lines= runs=`, při
 *    importu ⚠ origin.imported, jinak bez shody ⚠ origin.unverified s důvody;
 *  - `zakázka ověřit "výstup.step" "deník.txt|.mcad"` = ověření hotového výstupu (STEP / PDF / DXF / .mcad) ze vstupních
 *    souborů – totéž dělá `mcad overit <výstup> <deník>`; výstup z jiného deníku nebo upravený soubor = ✗ origin.mismatch;
 *  - `zakázka deník` = deník jako soubor skriptu `denik-<zakázka>.txt` (vstup pro `mcad overit` u příjemce).
 */
import { tr } from "../i18n";
import { jobOf, journalOf, type JobCmd } from "../job";
import { journalText, originLabel, originMachine } from "../provenance";
import { docWithRunJournal } from "../w25pravda19/save-journal";
import { checkJournalText } from "../w26pohyb/journal-readback";
import { kv } from "./kv";
import { originFor, pendingOf, proveDoc, verifyOutputFile, withPending } from "./provenance-replay";
import { runOf } from "./run-doc";
import { coded, sayKv, sayKvAs, type OpCtx } from "./ops/util";

type ProvCmd = Extract<JobCmd, { op: "verify" } | { op: "journal" }>;

export async function provenanceOp(cmd: ProvCmd, ctx: OpCtx): Promise<void> {
  const r = runOf(ctx);
  // řádky tohoto běhu před příkazem patří do deníku (zapisuje se až na konci běhu)
  const doc = jobOf(r.doc) ? withPending(r.doc, await pendingOf(ctx)) : docWithRunJournal(ctx.report, r.doc, ctx.line);
  if (cmd.op === "journal") {
    const job = journalOf(doc);
    if (!job) throw new (await import("./codes")).CodedError("job.none");
    const name = (cmd.name ?? `denik-${job.id}.txt`).replace(/^.*[\\/]/, "");
    const data = new TextEncoder().encode(journalText(job));
    const f = await ctx.host.files.write({ name, mime: "text/plain", data, doc: r.doc.name, format: "txt" });
    // vlna 26 (N20-04): deník ověřený čtením zpět – doprovodný soubor neshodí ověření STEP
    const back = checkJournalText(job, new TextDecoder().decode(data));
    f.check = back;
    sayKv(ctx, kv([["file", f.name], ["job", job.id], ["bytes", data.length]]), tr("✓ deník zakázky {0} zapsán: {1} – ověření u příjemce: mcad overit <výstup> {1}", job.id, f.name), `  ${back.ok ? "✓" : "✗"} ${back.text}`);
    if (!back.ok) coded(ctx, "out.check-failed", { text: back.text });
    return;
  }
  if (cmd.output) {
    if (!cmd.journal) throw new Error(tr("zakázka ověřit \"výstup\" \"deník\" – chybí deník (soubor .mcad se zakázkou nebo deník z příkazu zakázka deník)"));
    const v = await verifyOutputFile(ctx.host, cmd.output, cmd.journal);
    const label = originLabel({ kind: v.kind, imports: v.imports });
    // kolo 10 (msg2, cizí agent T05): výpis patří ověřenému dílu, ne prázdné záložce relace „Nový díl“
    sayKvAs(
      ctx,
      v.doc ?? ctx.run.doc?.name,
      kv([["verdict", v.kind], ["file", cmd.output], ["format", v.format], ["job", v.job ?? "-"], ["journal", v.journal], ["stamp", v.stamp ? v.stamp.kind : "-"], ["geo", v.geo ?? "-"], ["replay", v.replayGeo ?? "-"], ["lines", v.lines], ["runs", v.runs], ["mismatch", v.mismatch ? 1 : 0], ...(v.latest ? ([["latest", v.latest.ok ? 1 : 0], ["revs", `r${v.latest.at}/r${v.latest.of}`]] as [string, string | number][]) : [])]),
      tr("Původ výstupu „{0}“: {1}", cmd.output, label),
      ...v.reasons.map((x) => `  – ${x}`),
    );
    // vlna 25 kolo 4 (A13 bod 3): výstup z dřívějšího stavu zakázky – verdikt původu platí, ale soubor není poslední revize
    if (v.latest && !v.latest.ok) coded(ctx, "origin.not-latest", { args: [cmd.output, `r${v.latest.at}/r${v.latest.of}`, v.latest.at, v.latest.of] });
    if (v.mismatch) coded(ctx, "origin.mismatch", { args: [v.reasons.join("; ")] });
    else if (v.kind === "imported") coded(ctx, "origin.imported", { args: [v.imports.join(", ")] });
    else if (v.kind === "undetermined") coded(ctx, "origin.unverified", { args: [v.reasons.join("; ") || "-"] });
    return;
  }
  const job = journalOf(doc);
  if (!job) throw new (await import("./codes")).CodedError("job.none");
  const p = await proveDoc(ctx.host, ctx.ws, doc);
  const o = originFor(doc);
  sayKv(
    ctx,
    kv([["verdict", o.kind], ["job", job.id], ["journal", p.journal], ["geo", p.geo ?? "-"], ["replay", p.replayGeo ?? "-"], ["dims", p.dims ?? "-"], ["lines", p.lines], ["runs", p.runs]]),
    tr("Původ „{0}“: {1} – deník {2} ({3} řádků, {4} běhů) přehrán v čisté relaci", r.doc.name, originLabel(o), p.journal, p.lines, p.runs),
    ...(o.kind === "native" ? [tr("  geometrie {0} = přehrání {1}{2}", p.geo ?? "-", p.replayGeo ?? "-", p.dims ? tr(" · kóty listu {0}", p.dims) : "")] : []),
    ...o.reasons.map((x) => `  – ${x}`),
    `  ${originMachine(o)}`,
  );
  if (o.kind === "imported") coded(ctx, "origin.imported", { args: [o.imports.join(", ")] });
  else if (o.kind === "undetermined") coded(ctx, "origin.unverified", { args: [o.reasons.join("; ") || "-"] });
}
