/**
 * Vlna 26 N20-06: kontrolní bod `mcad run` ve výstupní složce (`.mcad-pokracovani.json`) – z něj pokračuje
 * `mcad run skript --continue`. Zapisuje se i během dlouhého běhu, takže přežije limit času i kód 137. Poškozený nebo ručně
 * upravený soubor se nepoužije (otisk).
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import { changedLine, changedText, continuedText, prefixOf, type RunPoint } from "./continue-run";
import { noteBug } from "../w28hlaseni/quiet";
import { allowed } from "../w28omezeni/gate";

export const CONTINUE_FILE = ".mcad-pokracovani.json";
type Stored = { v: 1; line: number; next: number; errorLine: number | null; prefix: string[]; session: string };
const seal = (s: Stored) => createHash("sha256").update(`mcad-pokracovani|${JSON.stringify([s.v, s.line, s.next, s.errorLine, s.prefix, s.session])}`).digest("hex");
const fileIn = (dir: string) => path.join(dir, CONTINUE_FILE);

export function savePoint(dir: string, text: string, p: RunPoint<Uint8Array>, errorLine: number | null): void {
  if (!allowed("save")) return; // model z omezeného odkazu se na disk nepíše (SO28)
  const s: Stored = { v: 1, line: p.line, next: p.next, errorLine, prefix: prefixOf(text, p.next), session: Buffer.from(p.state).toString("base64") };
  try {
    fs.writeFileSync(`${fileIn(dir)}.tmp`, JSON.stringify({ ...s, h: seal(s) }), { mode: 0o600 });
    fs.renameSync(`${fileIn(dir)}.tmp`, fileIn(dir));
  } catch (bug0) {
    noteBug(bug0, "continue-store.savePoint");
    /* bez bodu se příště počítá od začátku */
  }
}
export const clearPoint = (dir: string): void => fs.rmSync(fileIn(dir), { force: true });

function read(dir: string): Stored | null {
  try {
    const { h, ...s } = JSON.parse(fs.readFileSync(fileIn(dir), "utf8")) as Stored & { h: string };
    return s.v === 1 && h === seal(s) ? s : null;
  } catch (bug0) {
    noteBug(bug0, "continue-store.read");
    return null;
  }
}
/** krátká rada po běhu (null = není odkud pokračovat) */
export function continueHint(dir: string, script: string): string | null {
  const s = read(dir);
  if (!s) return null;
  const fix = s.errorLine !== null ? tr("opravte řádek {0} a ", s.errorLine) : "";
  const text = (s.prefix[s.line - 1] ?? "").trim();
  const last = text ? tr(" (poslední dokončený: L{0} {1})", s.line, text.length > 60 ? `${text.slice(0, 59)}…` : text) : "";
  return tr("→ pokračovat jde od řádku {0}: {1}spusťte mcad run {2} --continue (stejný --out) – řádky 1–{3} se znovu neprovedou", s.next, fix, script, s.next - 1) + last;
}

export type Continued = { script: string; point: RunPoint<Uint8Array> };
/** `--continue`: text se stejnými čísly řádků a relace před chybou; chyba = proč pokračovat nejde */
export function loadPoint(dir: string, text: string): Continued | { error: string } {
  const s = read(dir);
  if (!s) return { error: tr("není odkud pokračovat – ve složce {0} není kontrolní bod (poslední běh prošel, skončil chybou hned na začátku, nebo je bod poškozený); spusťte celý skript bez --continue", dir) };
  const c = changedLine(s.prefix, text);
  if (c !== null) return { error: changedText(c, s.next) };
  return { script: continuedText(text, s.next), point: { line: s.line, next: s.next, state: new Uint8Array(Buffer.from(s.session, "base64")) } };
}
