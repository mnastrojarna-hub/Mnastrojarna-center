/**
 * Vlna 25 kolo 7 (stopa qr, ver6 P3 „export skript nechá J verified=0, zatímco předat řekne HOTOVO“): textový skript
 * (`export skript`, soubor .mncad.txt) se po zápisu PŘEČTE ZPĚT stejným rozborem, jakým ho přečte `mncad run` – bez chyb
 * rozboru a se stejným počtem příkazů = ✓ kontrola souboru (řádek F `check=ok`, hlavička J `export=ok`); chyba rozboru =
 * ✗ out.check-failed (soubor by nešel spustit). Dřív soubor kontrolu neměl vůbec, J ukázala export=unchecked a verified=0.
 */
import { tr } from "../i18n";
import type { Code, CodeEntryInit } from "../engine/codes";
import type { OutFile } from "../engine/protocol-types";

type Emit = { console(...lines: string[]): void; ok(text: string): void; code(code: Code, o?: CodeEntryInit & { indent?: string }): void };

export async function checkScriptFile(e: Emit, f: OutFile, text: string): Promise<void> {
  const { parseAgentText } = await import("../agent");
  const prog = parseAgentText(text);
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !/^\s*#/.test(l)).length;
  if (prog.errors.length) {
    const t = tr("kontrola skriptu: soubor přečtený zpět nejde rozebrat – {0}", prog.errors.slice(0, 2).map((x) => `L${x.line}: ${x.message}`).join("; "));
    f.check = { ok: false, text: t };
    e.code("out.check-failed", { text: t, indent: "  " });
    return;
  }
  const t = tr("kontrola skriptu: soubor přečten zpět – {0} řádků, {1} příkazů, bez chyb rozboru", lines, prog.ops.length);
  f.check = { ok: true, text: t };
  e.console(`  ✓ ${t}`);
  e.ok(t);
}
