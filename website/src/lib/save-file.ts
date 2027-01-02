/**
 * Uložení souboru do počítače s dotazem na místo a název.
 *  – Chrome / Edge / Opera: systémový dialog „Uložit jako“ (File System Access API); dialog se otevře PŘED výpočtem dat,
 *    aby platilo uživatelské gesto i u delšího exportu (STEP, PDF).
 *  – Firefox / Safari: dotaz na název souboru (dialog na stránce, ne `window.prompt`) a stažení do složky Stažené
 *    (prohlížeč umí nabídnout i vlastní umístění, je-li zapnuto „Vždy se zeptat, kam soubory ukládat“).
 *  – Automatizace / AI agent (`navigator.webdriver`, `?agent=1`) a Nastavení → Soubory „bez dotazu“: přímé stažení pod
 *    výchozím názvem – žádné systémové okno, na kterém by automatizace uvízla.
 * Vrací true při uložení, false při zrušení uživatelem.
 */
import { askFileName } from "@/components/cad/ask-dialog";
import { demand, permit, rightForFile } from "@/cad/w28omezeni/gate";
import { isAutomation } from "./automation";


type PickerWindow = Window & {
  showSaveFilePicker?: (o: { suggestedName?: string; types?: { description?: string; accept: Record<string, string[]> }[]; excludeAcceptAllOption?: boolean }) => Promise<FileSystemFileHandle>;
};

export type SavedFile = { name: string; handle: FileSystemFileHandle | null };

const DESCRIPTIONS: Record<string, string> = {
  ".mcad": "Projekt Mnástrojárna CAD",
  ".step": "STEP (ISO 10303)",
  ".stp": "STEP (ISO 10303)",
  ".brep": "OpenCascade BREP",
  ".stl": "STL (3D tisk)",
  ".3mf": "3MF",
  ".obj": "Wavefront OBJ",
  ".glb": "glTF binární",
  ".wrl": "VRML",
  ".dxf": "DXF (AutoCAD výměnný formát)",
  ".dwg": "DWG (AutoCAD)",
  ".svg": "SVG",
  ".pdf": "PDF",
  ".csv": "CSV (tabulka)",
  ".json": "JSON",
};

function extOf(name: string) {
  const m = /\.[a-z0-9]+$/i.exec(name);
  return m ? m[0].toLowerCase() : "";
}

let direct = false;
/** Přímé stažení pod výchozím názvem bez dotazu (Nastavení → Soubory; pro automatizaci a AI agenty). */
export function setDirectDownload(v: boolean) {
  direct = v;
}
/** stahuje se bez dotazu? (nastavení, nebo prohlížeč ovládá automatizace / AI agent) */
export const isDirectDownload = () => direct || isAutomation();

/** Otevře dialog (nebo dotaz na název) a vrátí cíl; `null` = zrušeno. */
export async function pickSaveTarget(suggested: string, mime: string): Promise<SavedFile | null> {
  if (!permit(rightForFile(suggested))) return null; // omezený odkaz (SO28)
  if (isDirectDownload()) return { name: suggested, handle: null };
  const w = window as PickerWindow;
  const ext = extOf(suggested);
  const cleanMime = (mime.split(";")[0] || "application/octet-stream").trim();
  if (typeof w.showSaveFilePicker === "function") {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: suggested,
        types: ext ? [{ description: DESCRIPTIONS[ext] ?? `${ext.slice(1).toUpperCase()} soubor`, accept: { [cleanMime]: [ext] } }] : undefined,
      });
      return { name: handle.name, handle };
    } catch (e) {
      if ((e as Error).name === "AbortError") return null; // uživatel zrušil
      /* SecurityError (vypršelo gesto) nebo jiná chyba → záložní cesta níže */
    }
  }
  const typed = await askFileName(suggested); // dialog na stránce, ne window.prompt (automatizace by na něm uvízla)
  if (typed === null) return null;
  let name = typed.trim() || suggested;
  if (ext && !extOf(name)) name += ext;
  return { name, handle: null };
}

/** soubor zapsaný přímo na disk (oprávnění prohlížeče k souboru) – R26: rodina souborů si ho pamatuje pro příští přepsání */
export type WrittenFile = { name: string; handle: FileSystemFileHandle; mtime: number; size: number };
const written: WrittenFile[] = [];
/** naposledy zapsaný soubor toho názvu (vyzvednutím se zapomene) */
export function takeWritten(name: string): WrittenFile | null {
  const i = written.findIndex((x) => x.name === name);
  return i < 0 ? null : written.splice(i, 1)[0];
}

let onSaved: () => void = () => undefined;
/** počítadlo používání: uložený nebo převedený soubor je taky práce v CADu (PO28) */
export const setSaveListener = (f: () => void) => void (onSaved = f);

/** Zapíše data do cíle z `pickSaveTarget` (handle) nebo spustí stažení. */
export async function writeSaved(target: SavedFile, data: BlobPart, mime: string): Promise<void> {
  demand(rightForFile(target.name));
  await writeTo(target, data, mime);
  onSaved();
}
async function writeTo(target: SavedFile, data: BlobPart, mime: string): Promise<void> {
  const blob = new Blob([data], { type: mime });
  if (target.handle) {
    const ws = await target.handle.createWritable();
    await ws.write(blob);
    await ws.close();
    try {
      const f = await target.handle.getFile();
      written.unshift({ name: target.name, handle: target.handle, mtime: f.lastModified, size: f.size });
      written.length = Math.min(written.length, 12);
    } catch {
      /* soubor je zapsaný; bez jeho času se příště nepřepíše sám */
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = target.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Uloží soubor: nejdřív dotaz na místo a název, pak (případně asynchronní) výroba dat a zápis.
 * `data` může být funkce – zavolá se až po potvrzení dialogu (export se nepočítá zbytečně, když uživatel zruší).
 */
export async function saveFile(suggested: string, data: BlobPart | (() => Promise<BlobPart> | BlobPart), mime: string): Promise<SavedFile | null> {
  const target = await pickSaveTarget(suggested, mime);
  if (!target) return null;
  const payload = typeof data === "function" ? await data() : data;
  await writeSaved(target, payload, mime);
  return target;
}

