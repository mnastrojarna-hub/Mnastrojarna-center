/**
 * Protokol 1 : 1 spočítaný z dokumentu (vlna 24, R12): soupis předlohy × kontrolní výkres (pohledy z jádra, kóty listu) ×
 * model (hmotnost, kusovník). Jeden výpočet pro příkaz `předloha protokol` (reference/run.ts) i pro bránu exportu, která
 * uložený protokol přepočítá a porovná (kolo 4, OPP2-8 – podvržené počty v .mncad / JSON výstup neověří).
 */
import type { DrawingResult, PlacedView } from "../drawing";
import type { CadDoc, DrawingAnnotation } from "../types";
import { controlSheetOf, modelPrint, sheetPrint } from "./print";
import { invPrint } from "./gate";
import { docLevel, levelExtras } from "../w26podsestavy/bom-level";
import { buildProtocol, type ProtoBomRow } from "./protocol";
import type { RefProtocol } from "./inventory";

/** výpočet listu v jádře (meta, volby) – `env.drawing` příkazu předlohy i `DrawingCompute` exportu */
export type ProtoDraw = (doc: CadDoc, meta: Record<string, unknown>, opts: Record<string, unknown>) => Promise<unknown>;
export type ProtoExtras = { massKg?: number; massAssumedKg?: number; massOpen?: string; bom?: { pos: number; name: string; qty: number; material?: string }[] };

/** texty výkresu, proti kterým se porovnají textové položky soupisu (poznámky, razítko, úpravy, popisy z modelu) */
export function docTexts(doc: CadDoc, skip?: string): string[] {
  const out: string[] = [];
  for (const s of doc.drawings ?? []) {
    const m = s.meta as Record<string, unknown>;
    for (const k of ["note", "hardness", "heatTreatment", "surfaceTreatment", "roughness", "edges", "tolerance", "name", "number"]) if (typeof m[k] === "string" && m[k]) out.push(m[k] as string);
    if (s.id === skip) continue;
    for (const a of s.annotations) {
      if (a.type === "note" || a.type === "text") out.push(a.text);
      else if (a.type === "callout") out.push(...a.lines);
    }
  }
  for (const f of doc.functional ?? []) if (f.text) out.push(f.text);
  return out;
}

/** protokol dokumentu (bez uložení): `p`, hotový kontrolní list (příloha PDF) a údaje razítka */
export async function docProtocol(doc: CadDoc, draw: ProtoDraw, extras: ProtoExtras = {}, at?: string): Promise<{ p: RefProtocol; sheetOut?: DrawingResult; title: { name?: string; number?: string; material?: string; roughness?: string } }> {
  const inv0 = doc.refList!;
  const { sheetMeta, sheetOptions, mergeSmart, newSheet } = await import("../drawing-agent");
  const { withAnnotations } = await import("../drawing");
  const s = controlSheetOf(doc);
  let control: { views: PlacedView[]; anns: DrawingAnnotation[] } | undefined;
  let sheetOut: DrawingResult | undefined;
  let title: { name?: string; number?: string; material?: string; roughness?: string };
  const texts = docTexts(doc, s?.id);
  if (s) {
    const idx = doc.drawings!.indexOf(s);
    const o = sheetOptions(s);
    const meta = sheetMeta(doc, s, idx, extras as never);
    const res = (await draw(doc, meta as never, o as Record<string, unknown>)) as import("../drawing-agent").SmartResult;
    let anns = s.annotations;
    if (o.dimensions === "smart" && res.smart) anns = mergeSmart(anns, o, res.smart, false, res.views)?.annotations ?? anns;
    const out = withAnnotations(res, anns);
    control = { views: res.views, anns };
    sheetOut = out;
    texts.push(...out.texts.map((t) => t.s));
    title = { name: meta.name, number: meta.number || doc.props?.number, material: meta.material, roughness: meta.roughness };
  } else {
    const main = doc.drawings?.[0] ?? newSheet(doc);
    const meta = sheetMeta(doc, main, 0, extras as never);
    title = { name: meta.name, number: meta.number || doc.props?.number, material: meta.material, roughness: meta.roughness };
  }
  const bom: ProtoBomRow[] | undefined = levelExtras(extras as never, docLevel(doc)).bom?.map((b) => ({ pos: String(b.pos), qty: b.qty, name: b.name, ...(b.material ? { material: b.material } : {}) }));
  const others = (doc.drawings ?? []).filter((x) => x.id !== s?.id).map((x) => x.annotations);
  const p = buildProtocol({ inv: inv0, control, others, title, texts, massKg: extras.massKg, ...(extras.massAssumedKg !== undefined ? { massAssumedKg: extras.massAssumedKg } : {}), ...(extras.massOpen ? { massOpen: extras.massOpen } : {}), bom, kind: doc.kind ?? "part", prints: { model: modelPrint(doc), inv: invPrint(inv0), sheet: sheetPrint(s) }, ...(at ? { at } : {}) });
  return { p, ...(sheetOut ? { sheetOut } : {}), title };
}

/** rozdíl přepočteného protokolu proti uloženému: položky s jiným stavem („P4 SHODA → NESHODA“), prázdné = shoda */
export function protocolDiff(stored: Pick<RefProtocol, "rows" | "counts">, now: Pick<RefProtocol, "rows" | "counts">): string[] {
  const was = new Map(stored.rows.map((r) => [r.id, r.status]));
  const out: string[] = [];
  for (const r of now.rows) if (was.get(r.id) !== r.status) out.push(`${r.id} ${was.get(r.id) ?? "—"} → ${r.status}`);
  for (const r of stored.rows) if (!now.rows.some((x) => x.id === r.id)) out.push(`${r.id} ${r.status} → —`);
  const keys = ["match", "mismatch", "missing", "illegible"] as const;
  if (!out.length && keys.some((k) => stored.counts[k] !== now.counts[k])) out.push(keys.map((k) => `${k} ${stored.counts[k]} → ${now.counts[k]}`).join(", "));
  return out;
}
