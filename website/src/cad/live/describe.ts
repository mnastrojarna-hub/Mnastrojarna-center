/**
 * Čitelný popis změny v živé relaci (vlna 24, kolo 5 – K13): zpráva o přepsání „Petr změnil Kvádr 1 › rozměr X: 20 → 22“
 * (L4) a záznam „kdo co změnil“ (L11). Cesta je cesta repliky (úseky SEP, prvek pole s id EL + id, složka vektoru TUP + i).
 */
import { tr } from "../i18n";
import { EL, SEP, TUP } from "./replica";

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** názvy běžných polí dokumentu (zbytek = klíč, jak je) */
function fieldName(k: string): string {
  switch (k) {
    case "size":
      return tr("rozměr");
    case "depth":
      return tr("hloubka");
    case "distance":
      return tr("vzdálenost");
    case "radius":
    case "r":
      return tr("poloměr");
    case "diameter":
      return tr("průměr");
    case "name":
    case "title":
      return tr("název");
    case "position":
      return tr("poloha");
    case "angle":
      return tr("úhel");
    case "height":
      return tr("výška");
    case "width":
      return tr("šířka");
    case "length":
      return tr("délka");
    case "thickness":
      return tr("tloušťka");
    case "count":
      return tr("počet");
    case "material":
      return tr("materiál");
    case "value":
      return tr("hodnota");
    case "expr":
      return tr("výraz");
    case "text":
      return tr("text");
    case "tolerance":
      return tr("tolerance");
    case "suffix":
      return tr("přípona");
    case "features":
      return tr("prvky");
    case "entities":
      return tr("entity skici");
    case "annotations":
      return tr("kóty a poznámky");
    case "drawings":
      return tr("listy výkresu");
    case "components":
      return tr("komponenty");
    case "props":
      return tr("vlastnosti");
    case "meta":
      return tr("razítko");
    case "variables":
      return tr("proměnné");
    case "tabs":
      return tr("záložky");
    default:
      return k;
  }
}
const AXES = ["X", "Y", "Z", "W"];
/** jméno prvku pole s id (název, popisek, číslo…) */
function itemName(e: Record<string, unknown>): string {
  for (const k of ["name", "title", "label", "text", "ref"]) if (typeof e[k] === "string" && e[k]) return String(e[k]).slice(0, 40);
  return String(e.id ?? "?");
}

export type PathInfo = { tab: string; item: string; field: string };
/** záložka, prvek (nejhlubší prvek s id) a pole na cestě */
export function describePath(ws: unknown, path: string): PathInfo {
  let n: unknown = ws;
  let tab = "";
  let item = "";
  let field: string[] = [];
  const segs = path ? path.split(SEP) : [];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (seg.startsWith(EL)) {
      const id = seg.slice(EL.length);
      const e = Array.isArray(n) ? n.find((x) => isPlain(x) && x.id === id) : undefined;
      const nm = isPlain(e) ? itemName(e) : id;
      if (i === 1 && segs[0] === "tabs") tab = nm;
      else item = nm;
      field = [];
      n = e;
    } else if (seg.startsWith(TUP)) {
      const k = Number(seg.slice(TUP.length));
      field.push(AXES[k] ?? String(k + 1));
      n = Array.isArray(n) ? n[k] : undefined;
    } else {
      if (!(i === 0 && seg === "tabs") && !(seg === "doc" && i === 2)) field.push(fieldName(seg));
      n = isPlain(n) ? n[seg] : undefined;
    }
  }
  return { tab, item, field: field.join(" ") };
}
/** krátký zápis hodnoty do zprávy */
export function fmtValue(v: unknown): string {
  if (v === undefined || v === null) return "—";
  if (typeof v === "number") return String(Math.round(v * 10000) / 10000).replace(".", ",");
  if (typeof v === "boolean") return v ? tr("ano") : tr("ne");
  if (typeof v === "string") return `„${v.length > 30 ? v.slice(0, 29) + "…" : v}“`;
  if (Array.isArray(v)) return v.every((x) => typeof x === "number") ? v.map((x) => fmtValue(x)).join(" × ") : tr("{0} položek", v.length);
  if (isPlain(v)) return itemName(v);
  return String(v);
}
/** „Kvádr 1 › rozměr X“ */
export function pathLabel(p: PathInfo): string {
  const a = [p.item, p.field].filter(Boolean).join(" › ");
  return a || p.tab || tr("dokument");
}
