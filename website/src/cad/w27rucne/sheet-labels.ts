/**
 * MG27-14: popisky 2D listu, které nejsou poznámkou – název pohledu („Půdorys“, „Rám / čelní pohled 1:5“), označení listu
 * v ručně kresleném razítku (číslo výkresu, datum, revize, „List 1/3“, popisek buňky). Do limitu 5 řádků volného textu se
 * nepočítají. Údaj dílu (materiál, tvrdost, tolerance…) ani pokyn popiskem není, ani když stojí vedle názvu pohledu.
 */
import { processWords, titleDataIn } from "../drawing-notes-rules";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

const DIR = "zepredu|zezadu|zleva|zprava|shora|zhora|zdola|zespodu|zevnitr|zvenku|predni|celni|zadni|levy|pravy|bocni|horni|spodni|dolni|vnitrni|vnejsi|podelny|pricny|front|rear|back|left|right|side|top|bottom|inside|outside|von vorn|von hinten|von links|von rechts|von oben|von unten|von innen|von aussen|vorder|hinter|seiten|drauf|unter|innen|aussen";
const VIEW = `(?:narys|pudorys|bokorys|podhled|rozvin|axonometrie|izometrie|3d(?: (?:pohled|nahled|view|ansicht))?|(?:${DIR}) (?:pohled|rez|view|section|elevation|ansicht|schnitt)|(?:pohled|rez|view|section|ansicht|schnitt)(?: (?:${DIR}))?|plan(?: view)?|elevation|isometric(?: view)?|flat pattern|vorderansicht|seitenansicht|draufsicht|untersicht|ruckansicht|innenansicht|aussenansicht|isometrie|abwicklung)`;
const SCALE = "(?:\\s*[,/–-]?\\s*\\(?(?:m\\s*|meritko\\s*|scale\\s*|massstab\\s*)?\\d+\\s*:\\s*\\d+\\)?)?";
const VIEW_RE = new RegExp(`^${VIEW}(?:\\s+[a-z](?:\\s*[-–]\\s*[a-z])?)?${SCALE}$`);

const NUMBER_RE = /^(?!(?:ISO|EN|DIN|CSN|ČSN|HRC|HV|HB|RA|RZ|RAL)(?![A-Z]))[A-Z]{1,6}\d{0,4}(?:[-.–_]\d{1,6}){1,4}[A-Z]?$/;
const DATE_RE = /^(?:\d{1,2}\s*\.\s*\d{1,2}\s*\.\s*\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})$/;
const REV_RE = /^(?:(?:rev|revize|revision)\.?\s*[A-Z0-9]{1,3}|R\d{2}|(?:list|sheet|blatt)\s*\d{1,3}\s*(?:\/|z|of|von)\s*\d{1,3}|M(?:ěřítko|assstab|aßstab)?\s*\d+\s*:\s*\d+)$/i;

export function isSheetLabel(t: string): boolean {
  const s = t.replace(/\s+/g, " ").trim();
  if (!s || s.length > 60 || t.includes("\n")) return false;
  if (NUMBER_RE.test(s) || DATE_RE.test(s) || REV_RE.test(s)) return true;
  // „Název celku / půdorys“: poslední část je název pohledu, před ní nejvýš pět slov bez údajů a pokynů
  const parts = s.split(/\s*[/|–]\s+|\s+-\s+/).filter(Boolean);
  const last = parts.length > 1 && /^\(?\d+\s*:\s*\d+\)?$/.test(parts.at(-1)!) ? parts.slice(0, -1) : parts;
  if (!last.length || last.length > 2 || !VIEW_RE.test(fold(last.at(-1)!))) return false;
  const name = last.length > 1 ? last[0] : "";
  if (/^\S{3,}(?:it|at|nout)(?:\s|$)/.test(fold(name))) return false; // sloveso (svařit, lakovat) = pokyn
  return !name || (name.split(" ").length <= 5 && !processWords(name).length && !titleDataIn(name).length);
}
