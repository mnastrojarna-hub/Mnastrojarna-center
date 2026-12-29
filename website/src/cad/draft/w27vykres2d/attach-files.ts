/**
 * Soubory přiložené k příkazům 2D výkresu (připojené výkresy, PDF, tabulka tisku): v okně je uživatel vybere, v textu je
 * agent přiloží k běhu, nebo zapíše v base64 za název. Obsah se drží jen v paměti pod názvem souboru.
 */
import { tr } from "../../i18n";
import { quiet } from "../../w28hlaseni/quiet";

const stash = new Map<string, Uint8Array>();
const base = (s: string) => s.split(/[\\/]/).pop()!.trim();
/** název bez cesty, přípony a diakritiky – porovnání „C:\\projekt\\Motor.dwg“ se souborem „motor.dwg“ */
export const stem = (s: string) => base(s).replace(/\.(dwg|dxf)$/i, "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

let source: ((name: string) => Promise<Uint8Array | null>) | null = null;
let pdfjs: (() => Promise<{ lib: unknown; docOptions?: Record<string, unknown> }>) | null = null;
/** soubory přiložené k běhu agenta a čtečka PDF hostitele (engine/ops/draft.ts) */
export function setDraftHost(o: { file?: typeof source; pdfjs?: typeof pdfjs }) {
  source = o.file ?? null;
  pdfjs = o.pdfjs ?? null;
}
export async function pdfReader(): Promise<{ lib: unknown; docOptions?: Record<string, unknown> }> {
  if (pdfjs) return pdfjs();
  const { loadPdfJs, pdfDocOptions } = await import("../../pdfjs");
  const { data: _d, ...docOptions } = pdfDocOptions(new Uint8Array(0));
  return { lib: await loadPdfJs(), docOptions };
}

/** obsah souboru příkazu: base64 za názvem, soubor vybraný v okně, nebo příloha běhu agenta */
export async function fileBytes(name: string, b64?: string): Promise<Uint8Array> {
  if (b64) {
    try {
      const s = atob(b64.replace(/^data:[^,]*,/, "").replace(/\s+/g, ""));
      return Uint8Array.from(s, (c) => c.charCodeAt(0));
    } catch {
      throw new Error(tr("obsah souboru „{0}“ není base64", name));
    }
  }
  const k = base(name).toLowerCase();
  const got = stash.get(k) ?? (await source?.(name).catch((bug0) => quiet(bug0, "attach-files.got", null)));
  if (!got) throw new Error(tr("soubor „{0}“ tu není – přiložte ho, nebo za název napište obsah v base64", name));
  return got;
}

/** okno výkresu: spustí textový příkaz (nastavuje pracovní plocha) */
export const filesUi: { run: ((line: string) => void) | null } = { run: null };

/** výběr souborů z počítače; po výběru spustí příkaz s jejich názvy. Bez okna (agent) = false. */
export function pickFiles(accept: string, multiple: boolean, cmd: string): boolean {
  if (typeof document === "undefined" || !filesUi.run) return false;
  document.querySelector("input[data-draft-attach]")?.remove();
  const i = document.createElement("input");
  Object.assign(i, { type: "file", accept, multiple });
  i.style.display = "none";
  i.dataset.draftAttach = cmd;
  i.onchange = async () => {
    const list = [...(i.files ?? [])];
    i.remove();
    for (const f of list) stash.set(f.name.toLowerCase(), new Uint8Array(await f.arrayBuffer()));
    if (list.length) filesUi.run?.(`${cmd} ${list.map((f) => `"${f.name.replace(/"/g, "")}"`).join(" ")}`);
  };
  document.body.appendChild(i);
  i.click();
  return true;
}
/** přiložený soubor pod názvem (testy, okno) */
export const stashFile = (name: string, bytes: Uint8Array) => void stash.set(base(name).toLowerCase(), bytes);
