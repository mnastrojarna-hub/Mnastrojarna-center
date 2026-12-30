/**
 * Provedení vybraných řádků nabídky (BD28-15 až 17). Pořadí: plochy → hodnoty z výkresu do modelu → přepočet listů → hodnoty
 * z modelu na listy → nová revize vydaných listů → soubory → porovnání cizího výkresu. `vše` vynechá rozpory a vydané listy.
 */
import { issueSheet, modelId, nextRev, reexportCmd } from "../doc-outputs";
import { parseTolArg } from "../drawing-tolrules";
import { mbdGeo } from "../engine/ops/functional";
import { runEngineOp } from "../engine/ops/registry";
import type { OpCtx } from "../engine/ops/util";
import { runFix } from "../engine/outputs-ops";
import { runOf } from "../engine/run-doc";
import { tr } from "../i18n";
import type { CadDoc, FunctionalMark } from "../types";
import { latestRecords, releaseOf, revisionFileName, updatePlan } from "../w26rodina/family";
import { put, topoOf } from "../w28bezvykresu/op";
import type { FactInput } from "../w28bezvykresu/parse";
import { freshSheet } from "./fresh-sheet";
import { linkPlan, rowText, sheetEnv, type LinkRow, type Side } from "./plan";
import type { TolDiff } from "./sheet-tols";

/** výběr: `vše`, nebo číslo / klíč řádku a u rozporu čí hodnota platí */
export type Pick = { ref: string; side?: Side };
export type Done = { ok: string[]; bad: string[]; left: LinkRow[]; /** záznamy exportů, které přepíše pruh aplikace */ files: string[] };

const err = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** údaj z listu do modelu; bez hodnoty na listu se z modelu odebere */
async function intoModel(ctx: OpCtx, d: CadDoc, x: TolDiff): Promise<CadDoc> {
  const marks = (d.functional ?? []).filter((m) => x.marks.includes(m.id));
  if (!x.sheet) {
    const drop = (m: FunctionalMark): FunctionalMark[] => {
      if (!x.marks.includes(m.id)) return [m];
      if (x.what === "tol") return [];
      const next = { ...m };
      if (x.what === "ra") delete next.ra;
      else next.gtol = m.gtol?.filter((g) => g.symbol !== x.gdt);
      if (!next.gtol?.length) delete next.gtol;
      return next.ra || next.gtol || next.seat ? [next] : [];
    };
    return { ...d, functional: (d.functional ?? []).flatMap(drop) };
  }
  if (x.what === "datum") throw new Error(tr("základnu mění jen model"));
  const [value, ...datum] = x.sheet.split(" ");
  const facts: FactInput = x.what === "tol" ? { tol: x.sheet } : x.what === "ra" ? { ra: x.sheet } : { gtol: [{ symbol: x.gdt!, value: datum.length && value === "Ø" ? `${value} ${datum.shift()}` : value, ...(datum.length ? { datum: datum.join(" ") } : {}) }] };
  if (!x.targets.length) {
    // prvek bez jediné plochy (kapsa, profil): hodnota se zapíše k témuž údaji
    if (x.what !== "tol" || !marks.length) throw new Error(tr("plochu v modelu nejde určit – údaj zadejte u plochy"));
    parseTolArg(x.sheet, 100);
    return { ...d, functional: d.functional!.map((m) => (x.marks.includes(m.id) ? { ...m, tol: x.sheet } : m)) };
  }
  const topo = await topoOf(ctx, d);
  for (const t of x.targets) d = (await put(ctx, mbdGeo(ctx), d, t, facts, topo, "user")).doc;
  return d;
}

/** název souboru bez přípony – příkaz exportu ji doplní sám */
const stem = (f: string) => f.replace(/\.[^.]+$/, "");

export async function applyLinks(ctx: OpCtx, picks: readonly Pick[] | "all"): Promise<Done> {
  const r = runOf(ctx);
  const set = (d: CadDoc) => {
    r.doc = d;
    r.changed = true;
  };
  const out: Done = { ok: [], bad: [], left: [], files: [] };
  const first = await linkPlan(ctx);
  const chosen = new Map<string, { row: LinkRow; side?: Side }>();
  if (picks === "all") for (const row of first.rows) row.act === "auto" || row.act === "show" ? chosen.set(row.key, { row, side: row.side }) : undefined;
  else
    for (const p of picks) {
      const row = first.rows.find((x) => x.key === p.ref) ?? (/^\d+$/.test(p.ref) ? first.rows[Number(p.ref) - 1] : undefined);
      if (!row) throw new Error(tr("aktualizovat výstupy: položka „{0}“ v nabídce není – vypište ji příkazem aktualizovat výstupy", p.ref));
      const side = p.side ?? row.side;
      if (row.kind === "tol" && !side) throw new Error(tr("aktualizovat výstupy: položka {0} je rozpor – zvolte {0}=model ({1}) nebo {0}=výkres ({2})", first.rows.indexOf(row) + 1, row.model || tr("není"), row.onSheet || tr("není")));
      if (p.side && row.kind !== "tol") throw new Error(tr("aktualizovat výstupy: volba model / výkres patří jen k toleranci, drsnosti a geometrické toleranci"));
      chosen.set(row.key, { row, ...(side ? { side } : {}) });
    }
  const all = [...chosen.values()];
  // dvě různé hodnoty z listů pro tentýž údaj: nerozhodne se podle pořadí
  const into = all.filter((x) => x.row.kind === "tol" && x.side === "sheet");
  for (const x of into) {
    const o = into.find((y) => y !== x && y.row.diff!.key === x.row.diff!.key && y.row.onSheet !== x.row.onSheet);
    if (o) throw new Error(tr("{0}: výkres {1} má {2} a výkres {3} má {4} – vyberte jen jeden", x.row.text, x.row.sheet!, x.row.onSheet || "–", o.row.sheet!, o.row.onSheet || "–"));
  }
  const step = async (row: LinkRow, fn: () => Promise<unknown>) => {
    try {
      await fn();
      out.ok.push(rowText(row));
      return true;
    } catch (e) {
      out.bad.push(`${rowText(row)}: ${err(e)}`);
      return false;
    }
  };
  const fix = async (cmd: string) => {
    const f = await runFix(ctx, cmd);
    if (!f.ran) throw new Error(tr("příkaz „{0}“ nedoběhl", cmd));
    return f.problems;
  };

  for (const x of all) if (x.row.kind === "faces") await step(x.row, () => fix("funkční dohledat"));
  const seen = new Set<string>();
  const restamp = new Set<string>();
  for (const x of into) {
    if (seen.has(x.row.diff!.key)) continue;
    if (await step(x.row, async () => set(await intoModel(ctx, r.doc, x.row.diff!)))) seen.add(x.row.diff!.key);
  }
  if (seen.size) for (const s of r.doc.drawings ?? []) if (!s.issued) restamp.add(s.id);

  const reissue = new Set<string>();
  const id = modelId(r.doc);
  for (const x of all) {
    if (x.row.kind === "file" && x.row.act === "revision") for (const s of r.doc.drawings ?? []) if (x.row.rec!.sheets?.includes(s.id) && s.issued) reissue.add(s.id);
    if (x.row.act === "revision" && x.row.sheetId && r.doc.drawings?.some((s) => s.id === x.row.sheetId && s.issued)) reissue.add(x.row.sheetId);
  }
  // vydaný list se přepočítá jen s novou revizí; soubor nové revize potřebuje přepočítaný list
  for (const s of [...(r.doc.drawings ?? [])]) {
    const row = all.find((x) => x.row.key === `sheet:${s.id}`)?.row;
    if (!row && !reissue.has(s.id)) continue;
    const go = async () => {
      const env = await sheetEnv(ctx, r.doc);
      const f = await freshSheet(r.doc, r.doc.drawings!.findIndex((y) => y.id === s.id), env.compute, env.extras, id);
      if (f.touched) set(f.doc);
    };
    if (row) await step(row, go);
    else await go();
  }
  for (const s of [...(r.doc.drawings ?? [])]) {
    const mine = all.filter((x) => x.row.kind === "tol" && x.side === "model" && x.row.sheetId === s.id);
    const stamp = all.find((x) => x.row.key === `stamp:${s.id}`);
    if (!mine.length && !stamp && !restamp.has(s.id)) continue;
    const take = mine.map((x) => x.row.diff!.key);
    try {
      await runEngineOp({ k: "drawingCmd", cmd: { k: "mbd", take, at: s.id }, line: ctx.line } as Parameters<typeof runEngineOp>[0], ctx);
      out.ok.push(...mine.map((x) => rowText(x.row)), ...(stamp ? [rowText(stamp.row)] : []));
    } catch (e) {
      out.bad.push(tr("výkres {0}: {1}", s.name, err(e)));
    }
  }
  for (const s of [...(r.doc.drawings ?? [])]) {
    if (!reissue.has(s.id) || !s.issued) continue;
    try {
      const tol = all.some((x) => x.row.kind === "tol" && x.row.sheetId === s.id);
      const v = issueSheet(r.doc, s, { rev: nextRev(s.issued.rev), ...(tol ? { note: tr("změna tolerancí") } : {}) });
      set({ ...r.doc, drawings: r.doc.drawings!.map((y) => (y.id === s.id ? v.sheet : y)) });
      out.ok.push(tr("výkres {0} vydán jako revize {1}", s.name, v.rev));
    } catch (e) {
      out.bad.push(tr("výkres {0}: {1}", s.name, err(e)));
    }
  }
  // `vše`: hodnota převzatá do modelu z jednoho listu patří i na ostatní – druhé kolo, soubory až nakonec
  if (picks === "all" && seen.size) {
    const again = (await linkPlan(ctx)).rows.filter((x) => x.act === "auto" && x.kind !== "file" && x.kind !== "faces" && x.side !== "sheet" && !chosen.has(x.key));
    if (again.length) {
      const more = await applyLinks(ctx, again.map((x) => ({ ref: x.key })));
      out.ok.push(...more.ok);
      out.bad.push(...more.bad);
    }
  }
  await files(ctx, out, picks === "all" ? null : new Set(all.flatMap((x) => (x.row.kind === "file" ? [x.row.rec!.id] : []))), step, fix, first.rows);
  for (const x of all) if (x.row.kind === "foreign") await step(x.row, () => fix("předloha kontrola kót"));
  out.left = (await linkPlan(ctx)).rows.filter((x) => !(x.kind === "file" && out.files.includes(x.rec!.id)) && !(x.kind === "foreign" && chosen.has("foreign")));
  return out;
}

/** soubory: v aplikaci je přepíše pruh souborů (má k nim přístup a ptá se na změny odjinud), jinak se zopakuje export */
async function files(ctx: OpCtx, out: Done, ids: ReadonlySet<string> | null, step: (row: LinkRow, fn: () => Promise<unknown>) => Promise<boolean>, fix: (cmd: string) => Promise<string[]>, rows: readonly LinkRow[]): Promise<void> {
  const d = runOf(ctx).doc;
  const recs = ids ? latestRecords(d).filter((x) => ids.has(x.id)) : updatePlan(d).files.map((x) => x.rec);
  if (!recs.length) return;
  const ui = ctx.host.ui?.family;
  if (ui) {
    out.files = recs.map((x) => x.id);
    return ui("update", out.files);
  }
  for (const rec of recs) {
    const rev = releaseOf(d, rec) === "newFile" ? d.drawings?.find((s) => rec.sheets?.includes(s.id) && s.issued)?.issued?.rev : undefined;
    const row = rows.find((x) => x.rec?.id === rec.id) ?? { key: `file:${rec.id}`, kind: "file", text: rec.file, act: "auto" };
    const cmd = reexportCmd(d, rec);
    await step(row, async () => {
      const had = new Set((runOf(ctx).doc.outputs ?? []).map((x) => x.id));
      const bad = await fix(rec.src || /\.zip$/i.test(rec.file) ? cmd : `${cmd} jako "${stem(rev ? revisionFileName(rec.file, rev) : rec.file)}"`);
      // brána výkresu může zápis odmítnout: soubor je hotový, jen když o něm vznikl nový záznam
      if (!runOf(ctx).doc.outputs?.some((x) => !had.has(x.id))) throw new Error(tr("soubor nevznikl ({0})", bad.join(", ") || "–"));
    });
  }
}
