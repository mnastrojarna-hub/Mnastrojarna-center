/**
 * Druhé otevření téhož souboru v jedné relaci (VE28-13). Rozbalení a čtení textu velké sestavy trvá na telefonu vteřiny, přitom
 * zákazník často zavře záložku a otevře stejný soubor znovu. Poslední velký projekt proto zůstává přečtený v paměti stránky
 * (nikam se neukládá, se zavřením stránky zmizí). Stejný soubor = stejný otisk SHA-256, délka a čas změny; jméno nerozhoduje.
 */
import { internBlobs } from "../blobs";
import { stripModelRev } from "../engine/project-json";
import type { CadDoc } from "../types";
import { noteShapes, shapesKept } from "./file-shapes";
import { isPacked, readProjectText } from "./pack-file";

/** menší soubor se přečte hned, pamatovat si ho nemá cenu */
const FROM = 512 * 1024;
/** kolik bajtů z každého konce zabaleného souboru jde do otisku */
const EDGE = 64 * 1024;
/** `raw` = co soubor nese navíc (neodeslaná hlášení), bez těžkých tvarů */
export type Opened = { raw: CadDoc; doc: CadDoc };
let last: { print: string; opened: Opened; shapes: string[] } | null = null;

async function printOf(file: Blob): Promise<string | null> {
  if (file.size < FROM || !globalThis.crypto?.subtle) return null; // bez zabezpečené stránky otisk není
  // zabalený soubor nese na konci kontrolní součet celého obsahu, stačí tedy začátek a konec; čitelný text se čte celý
  const packed = file.size > 4 * EDGE && isPacked(new Uint8Array(await file.slice(0, 2).arrayBuffer()));
  const part = packed ? new Blob([file.slice(0, EDGE), file.slice(-EDGE)]) : file;
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", await part.arrayBuffer()));
  return `${file.size}:${(file as File).lastModified ?? 0}:${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** projekt `.mcad`: přečtený, data importů v úložišti, hotové tvary dílů připravené k zobrazení */
export async function openProject(file: Blob): Promise<Opened> {
  const print = await printOf(file);
  if (print && last?.print === print && shapesKept(last.shapes)) return last.opened;
  const all = JSON.parse(await readProjectText(file)) as CadDoc & { shapes?: { parts?: object } };
  const doc = internBlobs(stripModelRev(all)); // data importů → úložiště (odkazy mnblob:); revize modelu patří souboru
  if (doc.app !== "mnastrojarna-cad") throw new Error("project-app");
  noteShapes(all); // hotové tvary dílů ze souboru – sestava se ukáže hned (VE28-08)
  const { shapes, ...raw } = all;
  const opened = { raw: raw as CadDoc, doc };
  if (print) last = { print, opened, shapes: Object.keys(shapes?.parts ?? {}) };
  return opened;
}
