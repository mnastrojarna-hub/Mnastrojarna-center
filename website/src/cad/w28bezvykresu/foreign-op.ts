/** Příkazy čtení cizích modelů (BD28-07): `barvy soubor …` a `tolerance soubor …`. Vrací nový dokument, zápis a obarvení dělá op.ts. */
import { ensureBlobs, isBlobRef, dataBytes } from "../blobs";
import type { FaceLite } from "../agent";
import { say, type OpCtx } from "../engine/ops/util";
import { tr } from "../i18n";
import { loadSettings, saveSettings } from "../settings";
import type { CadDoc } from "../types";
import { activeTable, bestTable, colorShapes, fileColors, fileTable, keepTable, meanColor, planTake, sameColor, type FileColor } from "./foreign";
import { factOfItem, pmiFacts, pmiGeneral } from "./foreign-pmi";
import { inputLine, nFaces } from "./legend";
import { put, type Geo } from "./op";
import type { FactInput, MbdCmd } from "./parse";
import { itemKey, type PmiItem } from "./pmi-plan";
import type { PmiFile } from "./pmi-read";
import { sameCylinder } from "./spec";
import { rowLabel, type ColorTable } from "./table";

type Topo = Parameters<typeof put>[5];
type Cmd = Extract<MbdCmd, { op: "file" | "pmi" }>;
const listF = (l: readonly number[], max = 10) => l.slice(0, max).map((i) => `F${i + 1}`).join(", ") + (l.length > max ? " …" : "");

export function colorLines(l: readonly FileColor[]): string[] {
  return l.map((c, i) => `  ${i + 1}. ${c.color} – ${nFaces(c.faces.length)}: ${colorShapes(c)} → ${c.row ? rowLabel(c.row) : tr("význam neznám")}`);
}

export async function foreignOp(cmd: Cmd, ctx: OpCtx, geo: Geo, d: CadDoc, topo: Topo): Promise<CadDoc> {
  if (cmd.op === "pmi") return pmiOp(!!cmd.take, ctx, geo, d, topo);
  const colors = fileColors(d, topo.faces, activeTable(d));
  if (!colors.length) throw new Error(tr("barvy soubor: díl nemá žádnou obarvenou plochu – otevřete soubor STEP, který barvy ploch nese"));
  const withTable = (table: ColorTable): CadDoc => ({ ...d, mbd: { ...d.mbd, table } });
  switch (cmd.act) {
    case "show": {
      const best = activeTable(d) ? null : bestTable(colors, loadSettings().customerTables ?? []);
      say(ctx, tr("Barvy ploch v dílu ({0}):", colors.length), ...colorLines(colors));
      if (best) say(ctx, tr("  nejlépe sedí tabulka zákazníka „{0}“ ({1} z {2} barev) – barvy soubor zákazník \"{0}\"", best.table.name, best.hits, colors.length));
      else if (colors.some((c) => !c.row)) say(ctx, tr("  zeptejte se zákazníka, co barvy znamenají, a zapište to: barvy soubor 1 H7"));
      return d;
    }
    case "mean": {
      const hit = cmd.color.startsWith("#") ? colors.find((c) => sameColor(c.color, cmd.color)) : colors[Number(cmd.color) - 1];
      if (!hit) throw new Error(tr("barvy soubor: barva „{0}“ na dílu není – výpis: barvy soubor", cmd.color));
      const table = meanColor(fileTable(d, tr("ze souboru")), hit.color, cmd.when);
      say(ctx, tr("✓ {0} = {1} ({2})", hit.color, rowLabel({ when: cmd.when }), nFaces(hit.faces.length)));
      const left = fileColors(d, topo.faces, table).filter((c) => !c.row).length;
      say(ctx, left ? tr("  bez významu zbývá barev: {0}", left) : tr("  všechny barvy mají význam – barvy soubor převzít, zapamatovat: barvy soubor uložit \"Firma\""));
      return withTable(table);
    }
    case "load": {
      const list = loadSettings().customerTables ?? [];
      const t = list.find((x) => x.name.toLowerCase() === cmd.customer.toLowerCase());
      if (!t) throw new Error(tr("barvy soubor: tabulku zákazníka „{0}“ nemám – uložené: {1}", cmd.customer, list.map((x) => x.name).join(", ") || "—"));
      const table = { name: t.name, rows: t.rows };
      say(ctx, tr("✓ barvy se čtou podle tabulky zákazníka „{0}“", t.name), ...colorLines(fileColors(d, topo.faces, table)));
      return withTable(table);
    }
    case "save": {
      const t = activeTable(d);
      if (!t) throw new Error(tr("barvy soubor: napřed určete význam barev – barvy soubor 1 H7"));
      const cur = loadSettings();
      const next = { ...cur, customerTables: keepTable(cur.customerTables, t, cmd.customer) };
      const ui = ctx.host.ui?.settings;
      if (ui) ui(next);
      else saveSettings(next);
      say(ctx, tr("✓ tabulka zákazníka „{0}“ zapamatována – příště: barvy soubor zákazník \"{0}\"", cmd.customer));
      return { ...d, mbd: { ...d.mbd, table: { name: cmd.customer, rows: t.rows } } };
    }
    case "take": {
      if (!colors.some((c) => c.row)) throw new Error(tr("barvy soubor: žádná barva nemá význam – určete ho: barvy soubor 1 H7"));
      const p = planTake(colors, topo.faces);
      const res = await write(ctx, geo, d, topo, p.set.flatMap((s) => s.faces.map((face) => ({ face, facts: s.facts }))));
      say(ctx, tr("✓ z barev převzato údajů: {0}", res.n));
      for (const s of p.set) say(ctx, `  ${inputLine(s.facts)}: ${listF(s.faces)}`);
      for (const m of p.misfit) say(ctx, tr("  ⚠ „{0}“ se k ploše nehodí, údaj nezapsán: {1}", rowLabel(m.row), listF(m.faces)));
      for (const c of p.vague) say(ctx, tr("  ⚠ „{0}“ neříká hodnotu, doplňte ji: {1} ({2})", rowLabel(c.row!), listF(c.faces), colorShapes(c)));
      for (const c of p.unknown) say(ctx, tr("  ⚠ barva {0} nemá význam: {1}", c.color, listF(c.faces)));
      for (const b of res.bad) say(ctx, `  ⚠ ${b}`);
      return res.doc;
    }
  }
}

/** zápis řady údajů; co plocha neunese (základna na válci …), se vypíše s důvodem a nezastaví zbytek */
async function write(ctx: OpCtx, geo: Geo, d0: CadDoc, topo: Topo, l: readonly { face: number; facts: FactInput }[]): Promise<{ doc: CadDoc; n: number; bad: string[] }> {
  let doc = d0;
  let n = 0;
  const bad: string[] = [];
  for (const x of l) {
    try {
      doc = (await put(ctx, geo, doc, { face: x.face }, x.facts, topo, "agent")).doc;
      n++;
    } catch (bug0) {
      if (!(bug0 instanceof Error) || bug0.name !== "Error") throw bug0; // jen srozumitelné odmítnutí údaje, ne pád
      bad.push(`F${x.face + 1} ${inputLine(x.facts)}: ${bug0.message}`);
    }
  }
  return { doc, n, bad };
}

/** STEP, ze kterého díl je; čísla ploch souboru platí jen pro nezměněný tvar */
async function sourceStep(d: CadDoc): Promise<Uint8Array> {
  const solid = d.features.filter((f) => !f.suppressed && f.type !== "sketch");
  const f = solid.find((x) => x.type === "import" && x.format === "step");
  if (f?.type !== "import") throw new Error(tr("tolerance soubor: díl není ze souboru STEP"));
  if (solid.length > 1) throw new Error(tr("tolerance soubor: díl má po načtení další prvky a plochy se přečíslovaly – otevřete soubor STEP znovu a tolerance převezměte hned"));
  if (isBlobRef(f.data)) await ensureBlobs([f.data]);
  return dataBytes(f.data, f.fileName);
}

/** průměr v souboru musí sedět s plochou modelu, jinak by údaj skončil jinde */
function fitsFace(item: PmiItem, f: FaceLite | undefined): boolean {
  if (!f) return false;
  return item.t !== "size" || (!!f.cyl && Math.abs(2 * f.cyl.r - item.nominal) < 0.01);
}

async function pmiOp(take: boolean, ctx: OpCtx, geo: Geo, d: CadDoc, topo: Topo): Promise<CadDoc> {
  const bytes = await sourceStep(d);
  const { readPmi } = await import("./pmi-read");
  const file: PmiFile = readPmi(bytes);
  const none = tr("→ soubor STEP nenese tolerance čitelné strojem ({0}) – může mít barvy: barvy soubor", file.schema.split(/[\s{]/)[0] || "STEP");
  if (!file.items.length) {
    say(ctx, none);
    return d;
  }
  if (!take) {
    say(ctx, tr("Tolerance v souboru STEP ({0}) – převzít: tolerance soubor převzít", file.items.length), ...file.items.map((x) => `  ${itemKey(x.faces, x.item)}`));
    return d;
  }
  const at = new Map(topo.faces.map((f) => [f.index, f]));
  const moved = file.items.find((x) => x.faces.some((i) => !fitsFace(x.item, at.get(i))));
  if (moved) throw new Error(tr("tolerance soubor: plochy souboru neodpovídají modelu ({0}) – nic se nezapsalo", itemKey(moved.faces, moved.item)));
  const todo: { face: number; facts: FactInput }[] = [];
  for (const x of pmiFacts(file)) {
    const seen = new Set<number>();
    for (const i of x.facts.datum ? [x.face] : x.faces) {
      if (seen.has(i)) continue;
      sameCylinder(topo.faces, i).forEach((k) => seen.add(k));
      todo.push({ face: i, facts: x.facts });
    }
  }
  const res = await write(ctx, geo, d, topo, todo);
  const general = pmiGeneral(file);
  const doc = general ? { ...res.doc, mbd: { ...res.doc.mbd, general } } : res.doc;
  say(ctx, tr("✓ ze souboru STEP převzato údajů: {0}", res.n));
  if (general) say(ctx, tr("✓ obecná tolerance dílu: {0} – platí pro plochy bez vlastního údaje", [general.tol, general.ra].filter(Boolean).join(", ")));
  // texty a závity nemají u plochy načteného tvaru vlastní zápis – ať se neztratí mlčky
  const rest = file.items.filter((x) => (x.faces.length ? !factOfItem(x.item) : !(x.item.t === "text" && /^general (?:tolerance|roughness)$/.test(x.item.name))));
  for (const b of res.bad) say(ctx, `  ⚠ ${b}`);
  for (const x of rest) say(ctx, tr("  ⚠ jen jako text v souboru: {0}", itemKey(x.faces, x.item)));
  return doc;
}
