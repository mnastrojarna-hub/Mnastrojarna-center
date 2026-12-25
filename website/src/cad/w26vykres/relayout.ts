/**
 * Vlna 26: místa, která `výkres auto` vybral podle hotového listu (izometrie, detaily), platí jen pro tehdejší rozvržení.
 * Změna formátu, orientace, měřítka nebo pohledů je zruší – obrázky se umístí znovu na volné místo.
 */
import type { DetailView, DrawingOptions } from "../drawing";

const LAYOUT: (keyof DrawingOptions)[] = ["sheet", "orientation", "scale", "views", "section", "rotation"];

/** volby po změně `patch` (sloučené), bez zastaralých automatických umístění */
export function relayout<T extends Partial<DrawingOptions>>(o: T, patch: Partial<DrawingOptions>): T {
  if (!LAYOUT.some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(o[k]))) return { ...o, ...patch };
  const n = { ...o, ...patch };
  if (!("isoAt" in patch)) n.isoAt = undefined;
  if (!("details" in patch) && n.details?.some((d) => d.auto && d.at)) n.details = n.details.map((d): DetailView => (d.auto ? { ...d, at: undefined } : d));
  // řez na místě pohledu, který na listu není nebo má jinou rovinu, kreslí jádro vedle – volba bez řezu nemá smysl
  if (!n.section) n.sectionIn = undefined;
  return n;
}
