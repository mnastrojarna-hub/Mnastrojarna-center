/**
 * Soubory na disku, které program zapsal (R26-02, R26-06): ke kterému záznamu exportu soubor patří, jestli ho program smí
 * přepsat a jestli ho mezitím nezměnil jiný program. Prohlížeč to dovolí jen v Chrome a Edge na počítači (File System
 * Access API); jinde odkaz nevznikne a zůstává tlačítko „Aktualizovat vše“.
 *
 * Odkaz žije v paměti stránky. Do prohlížeče se uloží jen, když si uživatel zapnul šifrované ukládání dokumentů – v režimu
 * „neukládat“ (výchozí, ochrana dokumentace) po zavření nezůstane ani název souboru.
 */
import { persistMode } from "@/cad/vault";
import { takeWritten, type WrittenFile } from "@/lib/save-file";
import type { ExportRecord } from "@/cad/types";
import { noteBug } from "@/cad/w28hlaseni/quiet";

export type FileLink = WrittenFile;
type Perm = "granted" | "denied" | "prompt";
type PermHandle = FileSystemFileHandle & { queryPermission?: (o: { mode: "readwrite" }) => Promise<Perm>; requestPermission?: (o: { mode: "readwrite" }) => Promise<Perm> };

const links = new Map<string, FileLink>();
const DB = "mn-cad-files-v1";
const STORE = "links";

function db(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    if (typeof indexedDB === "undefined" || persistMode() !== "encrypted") return res(null);
    try {
      const q = indexedDB.open(DB, 1);
      q.onupgradeneeded = () => q.result.createObjectStore(STORE);
      q.onsuccess = () => res(q.result);
      q.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
}
async function store(id: string, l: FileLink): Promise<void> {
  const d = await db();
  if (!d) return;
  try {
    const t = d.transaction(STORE, "readwrite");
    t.objectStore(STORE).put(l, id);
    t.oncomplete = () => d.close();
  } catch {
    d.close(); // soubor nejde uložit (náhradní soubor ve zkoušce) – zůstane v paměti
  }
}
async function load(id: string): Promise<FileLink | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((res) => {
    const q = d.transaction(STORE).objectStore(STORE).get(id);
    q.onsuccess = () => (d.close(), res((q.result as FileLink) ?? null));
    q.onerror = () => (d.close(), res(null));
  });
}

export const linkOf = (rec: Pick<ExportRecord, "id">): FileLink | undefined => links.get(rec.id);
export function setLink(id: string, l: FileLink): void {
  links.set(id, l);
  void store(id, l);
}
/** nové záznamy exportů dostanou soubor, který se pod jejich názvem právě zapsal; starší odkazy se dočtou z prohlížeče */
const asked = new Set<string>();
export async function bindRecords(recs: readonly ExportRecord[]): Promise<boolean> {
  let changed = false;
  for (const r of recs) {
    if (links.has(r.id)) continue;
    const w = takeWritten(r.file);
    if (w) {
      setLink(r.id, w);
      changed = true;
    } else if (!asked.has(r.id)) {
      asked.add(r.id);
      const l = await load(r.id);
      if (l && !links.has(r.id)) {
        links.set(r.id, l);
        changed = true;
      }
    }
  }
  return changed;
}

/** smí se soubor přepsat? `ask` = z kliknutí, prohlížeč se může zeptat */
export async function mayWrite(l: FileLink, ask: boolean): Promise<boolean> {
  const h = l.handle as PermHandle;
  try {
    if (!h.queryPermission) return true;
    if ((await h.queryPermission({ mode: "readwrite" })) === "granted") return true;
    return ask && !!h.requestPermission && (await h.requestPermission({ mode: "readwrite" })) === "granted";
  } catch (bug0) {
    noteBug(bug0, "file-links.mayWrite");
    return false;
  }
}
/** stav souboru na disku: same = tak, jak ho program zapsal · changed = změnil ho někdo jiný · gone = nejde přečíst */
export async function diskState(l: FileLink): Promise<"same" | "changed" | "gone"> {
  try {
    const f = await l.handle.getFile();
    return f.lastModified === l.mtime && f.size === l.size ? "same" : "changed";
  } catch (bug0) {
    noteBug(bug0, "file-links.diskState");
    return "gone";
  }
}
