/**
 * VE28-02 (kolo 3): `selection()` vrací díl v podsestavě jako `#1/Kostka#2` (leaf-ref.ts). Příkazy sestavy umí komponentu nejvyšší
 * úrovně – tady se odkaz na díl uvnitř převede: vazba `"#1/Kostka#2" F3` = `#1 F3@Kostka#2`, skrýt / zobrazit = jen ten kus.
 */
import type { AsmCmd, FaceSpec } from "../agent-asm";
import { flattenLeaves } from "../asm-flatten";
import { tr } from "../i18n";
import { leafByRef } from "../leaf-ref";
import type { AsmComponent, CadDoc } from "../types";

const INNER = /^\s*(#\d+)\/(.+)$/;

/** vazba: díl uvnitř podsestavy se přesune do ploch té strany (`@Díl`) */
export function innerMate<T extends Extract<AsmCmd, { k: "mate" }>>(cmd: T): T {
  const out = { ...cmd };
  for (const [side, faces] of [["a", ["faceA", "faceA2"]], ["b", ["faceB", "faceB2"]], ["c", ["faceC"]]] as const) {
    const m = INNER.exec(out[side] ?? "");
    if (!m) continue;
    // ukotvit jde jen celá komponenta – odkaz zůstane, chyba ji vyjmenuje
    if (cmd.kind === "fixed") continue;
    out[side] = m[1];
    const leaf = m[2].trim().split("/").join(" › ");
    for (const k of faces) {
      const f: FaceSpec | undefined = out[k];
      if (f && !f.leaf) out[k] = { ...f, leaf, raw: `${f.raw}@${leaf}` };
    }
  }
  return out;
}

/** `sestava skrýt|zobrazit "#1/Kostka#2"` – skryje jen tento kus (null = příkaz se týká komponenty nejvyšší úrovně) */
export function innerHide(doc: CadDoc, cmd: Extract<AsmCmd, { k: "comp" }>): { doc: CadDoc; line: string } | null {
  if (!INNER.test(cmd.comp) || cmd.patch.hidden === undefined || Object.values(cmd.patch).filter((v) => v !== undefined).length !== 1) return null;
  const hide = cmd.patch.hidden;
  const leaf = leafByRef(doc, flattenLeaves(doc), cmd.comp);
  const walk = (comps: AsmComponent[] | undefined, [id, ...rest]: string[]): AsmComponent[] =>
    (comps ?? []).map((c) => {
      if (c.id !== id) return c;
      if (rest.length && c.source.kind === "asm") return { ...c, source: { ...c.source, doc: { ...c.source.doc, components: walk(c.source.doc.components, rest) } } };
      return { ...c, hidden: hide || undefined };
    });
  return { doc: { ...doc, components: walk(doc.components, leaf.id.split("/")) }, line: `✓ „${cmd.comp.trim()}“: ${hide ? tr("skrytá") : tr("zobrazená")}` };
}
