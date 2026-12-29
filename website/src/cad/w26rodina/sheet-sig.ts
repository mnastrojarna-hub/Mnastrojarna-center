/**
 * Otisk obsahu listů výkresu (R26-03): podle něj program pozná, že se výkres od exportu změnil a PDF / DXF je starší než list.
 *
 * Do otisku patří jen to, co na list zapsal člověk nebo příkaz: volby, razítko, ruční kóty a poznámky a ruční úpravy
 * vygenerovaných kót. Nepatří do něj, co program doplňuje sám – vygenerované kóty (změní se jen s modelem, a tu hlídá otisk
 * modelu), výchozí volby, datum otevření, razítko přepočtu, vydání a původ. Jinak by pouhé otevření výkresu hlásilo „zastaralé“.
 */
import { hashPair } from "../assembly";
import { splitSuffix } from "../dim-suffix";
import type { CadDoc, DrawingAnnotation, DrawingDoc } from "../types";

/** výchozí volby listu (shodné s `defaultDrawingOptions` – hlídá test; modul výkresu je na tohle místo příliš velký) */
export const DEFAULT_OPTIONS: Record<string, unknown> = {
  sheet: "auto",
  orientation: "landscape",
  scale: "auto",
  projection: "E",
  views: { front: true, top: true, left: true, right: false, back: false, bottom: false, iso: true },
  hidden: false,
  section: null,
  centerLines: true,
  dimensions: "auto",
  balloons: true,
  holeTable: false,
  details: [],
  rotation: 0,
  models: [],
};
const GENERATED = new Set(["smartGen"]);
/** z razítka: hodnoty z modelu a datum – jejich změnu hlídá otisk údajů dílu */
const META_SKIP = new Set(["date", "material", "massKg", "bom", "components", "sheetIndex", "sheetCount", "modelRev"]);

const empty = (v: unknown) => v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && !v.length);
/** klíče podle abecedy, bez prázdných hodnot – pořadí a „nezadáno“ nejsou změna */
function norm(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(norm);
  if (!v || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(o)
      .filter((k) => !empty(o[k]))
      .sort()
      .map((k) => [k, norm(o[k])]),
  );
}
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

function options(o: Record<string, unknown>): unknown {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (GENERATED.has(k)) continue;
    const def = DEFAULT_OPTIONS[k];
    const full = k === "views" && v && typeof v === "object" ? { ...(def as object), ...(v as object) } : v;
    if (!(k in DEFAULT_OPTIONS ? same(full, def) && empty(full) === empty(def) : empty(full))) out[k] = empty(full) ? "vypnuto" : full;
  }
  return norm(out);
}

/** ruční úprava vygenerované poznámky; bez úpravy null (poznámku vlastní generátor) */
function edited(a: DrawingAnnotation): unknown {
  const x = a as DrawingAnnotation & Record<string, unknown>;
  const user = a.type === "dim" ? splitSuffix(a as { prefix?: string; suffix?: string }).user.trim() : "";
  const e = { placed: a.placed ? [x.offset, x.ang, x.at] : undefined, rev: a.rev, tolShow: a.tolShow, tolerance: x.tolerance, tol: x.tol, text: a.type === "dim" ? x.text : undefined, user };
  const n = norm(e) as object;
  return Object.keys(n).length ? [a.auto, n] : null;
}

function sheetSig(doc: Pick<CadDoc, "name" | "props">, s: DrawingDoc): string {
  const meta: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s.meta ?? {})) {
    if (META_SKIP.has(k)) continue;
    if ((k === "name" && v === doc.name) || (["number", "author", "revision"].includes(k) && v === (doc.props as Record<string, unknown> | undefined)?.[k])) continue;
    meta[k] = v;
  }
  const anns = (s.annotations ?? []).flatMap((a) => {
    if (a.auto) {
      const e = edited(a);
      return e ? [JSON.stringify(e)] : [];
    }
    const { id: _id, no: _no, by: _by, ...rest } = a as DrawingAnnotation & { no?: number; by?: string };
    void [_id, _no, _by];
    return [JSON.stringify(norm(rest))];
  });
  const [a, b] = hashPair(JSON.stringify([s.name, s.drawing ?? "", options(s.options ?? {}), norm(meta), anns.sort()]));
  return a.toString(36) + b.toString(36);
}

/** otisk listů exportu (podle id); chybějící list = jiný otisk, žádné listy = prázdný řetězec */
export function sheetsSig(doc: Pick<CadDoc, "name" | "props" | "drawings">, ids: readonly string[] | undefined): string {
  if (!ids?.length) return "";
  return ids
    .map((id) => {
      const s = doc.drawings?.find((x) => x.id === id);
      return s ? sheetSig(doc, s) : "-";
    })
    .join(".");
}
