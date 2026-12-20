/**
 * Kolo 19 vlny 25, stopa „vstup“ – N19-18: proč předlohu nejde připojit, rozhodnuté PŘED načtením.
 *
 * Dřív `předloha "x.pdf"` v hostiteli bez pdf.js dala ✗ host.app-only i pro soubor, který vůbec nebyl mezi vstupy, a
 * `vymodelovat podle` / `překreslit` za ní přidaly druhé ✗ „připojte soubor (… CLI --files) a zopakujte“ – rozpor
 * (připojení souboru funkci prohlížeče nezpřístupní). Pořadí teď: chybí soubor (✗ file.missing se seznamem vstupů) →
 * nepodporovaný formát (✗ reference.unsupported s podporovanými formáty) → PDF bez pdf.js (✗ host.app-only s přechodem do
 * prohlížeče se stejnou zakázkou). Jen jedna z nich, žádná rada „připojit znovu“ navíc.
 */
import { tr } from "../i18n";

export type RefInputIssue =
  | { kind: "missing"; name: string; available: string }
  | { kind: "unsupported"; name: string; format: string }
  | { kind: "app-only"; name: string }
  | null;

const isPdfBytes = (u8: Uint8Array) => u8.length > 4 && u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46;
const isDwgBytes = (u8: Uint8Array) => u8.length > 6 && u8[0] === 0x41 && u8[1] === 0x43 && u8[2] === 0x31; // „AC1…“
const isImageBytes = (u8: Uint8Array) =>
  (u8.length > 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) ||
  (u8.length > 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) ||
  (u8.length > 12 && String.fromCharCode(...u8.slice(0, 4)) === "RIFF") ||
  (u8.length > 6 && String.fromCharCode(...u8.slice(0, 4)) === "GIF8");
/** přípony, které předloha čte (výkres i fotografie / sken k ručnímu soupisu) */
const SUPPORTED = new Set(["dwg", "dxf", "pdf", "png", "jpg", "jpeg", "webp", "gif"]);
/** přípony, které jsou zjevně něco jiného než výkres (model, dokument) – rozhodne přípona, i když obsah nečteme */
const KNOWN_OTHER = new Set(["step", "stp", "iges", "igs", "stl", "obj", "3mf", "brep", "mncad", "doc", "docx", "xls", "xlsx", "csv", "txt", "svg", "tif", "tiff", "bmp", "zip"]);

const ext = (n: string) => (/\.([a-z0-9]{1,5})$/i.exec(n)?.[1] ?? "").toLowerCase();

/**
 * Posouzení vstupu `předloha "name"` (bez vložených dat): `file` = nalezený vstup hostitele (null = není mezi vstupy).
 * null = lze načíst (případná chyba čtení přijde až ze čtečky – rozbitý soubor).
 */
export function refInputIssue(name: string, file: { name: string; bytes: Uint8Array } | null, available: string[], hasPdfjs: boolean): RefInputIssue {
  if (!file) return { kind: "missing", name, available: available.join(", ") || "—" };
  const e = ext(file.name);
  const b = file.bytes;
  const pdf = isPdfBytes(b) || (e === "pdf" && !isDwgBytes(b) && !isImageBytes(b));
  if (!pdf && !isDwgBytes(b) && !isImageBytes(b) && (KNOWN_OTHER.has(e) || (e && !SUPPORTED.has(e)))) return { kind: "unsupported", name: file.name, format: e ? e.toUpperCase() : "?" };
  if (pdf && !hasPdfjs) return { kind: "app-only", name: file.name };
  return null;
}

/** argument ✗ host.app-only u PDF předlohy: přechod do prohlížeče se stejnou zakázkou (žádné „připoj znovu přes --files“) */
export const pdfAppOnlyArg = (name: string) =>
  tr("předloha PDF „{0}“ (pdf.js) – pokračuj v prohlížeči se stejnou zakázkou: otevři uložený projekt .mncad v aplikaci (www.mnastrojarna.cz/cad, Soubor → Otevřít), připoj tentýž PDF (konzole → Připojit soubor…) a zopakuj příkaz; DWG / DXF předlohu lze připojit i bez prohlížeče", name);

/** text ✗ reference.unsupported */
export const unsupportedArgs = (issue: Extract<RefInputIssue, { kind: "unsupported" }>) => [issue.name, issue.format];
