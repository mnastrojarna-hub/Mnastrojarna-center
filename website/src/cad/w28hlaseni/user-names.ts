/**
 * Vlna 28 – pokyn majitele: hlášení chyb nese jen to, co se týká našeho programu, žádná data uživatele. Jména dílů, sestav,
 * součástí, prvků, souborů a údaje z razítka se proto v textu hlášení nahradí pořadovým zástupcem (`<díl 1>`); stejný díl má
 * v jednom hlášení stejné číslo, takže souvislost zůstane. Příkaz, rozměry, kód ani důvod chyby se nemění.
 */
import type { RunReport } from "../engine/protocol-types";
import type { AsmComponent, CadDoc } from "../types";

/** jména z otevřených dokumentů včetně celého stromu podsestav (každý zdroj jednou) */
export function modelNames(docs: Iterable<CadDoc>): string[] {
  const out = new Set<string>();
  const done = new Set<object>();
  const doc = (d: CadDoc) => {
    if (!d || done.has(d)) return;
    done.add(d);
    out.add(d.name);
    if (d.props?.number) out.add(String(d.props.number));
    for (const f of d.features ?? []) out.add(f.name);
    for (const c of (d.components ?? []) as AsmComponent[]) {
      out.add(c.name);
      if (c.source.kind === "part" || c.source.kind === "asm") doc(c.source.doc);
    }
  };
  for (const d of docs) doc(d);
  return [...out].filter(Boolean);
}

/** jména z otevřených dokumentů k běhu, ze kterého může vzniknout hlášení; bez chyb a varování se nic neprochází */
export function withUserNames<T extends RunReport>(r: T, ws: { present(): CadDoc; listDocs(): { doc: CadDoc }[] }): T {
  if (r.counts.errors || r.counts.warnings || r.stopped || r.kernelFails?.length || r.entries.some((e) => e.code?.startsWith("report."))) r.userNames = modelNames([ws.present(), ...ws.listDocs().map((d) => d.doc)]);
  return r;
}

const Q = `["„“”]([^"„“”]+)["“”]`;
/** příkazy, za kterými stojí jméno zvolené uživatelem */
const NAMED = new RegExp(`(?:^|\\s)(?:díl|part|teil|sestava|assembly|baugruppe|podsestava|subassembly|komponenta|component|komponente|vlož|vložit|insert|einfügen|zakázka|job|auftrag|jméno|název|name)\\s+${Q}`, "giu");
const TITLE = /razítk|hlavičk|title|schriftfeld|zakázk|(^|\s)job\s|auftrag/iu;
/** údaj razítka, který je technický (materiál, tolerance, drsnost, měřítko …) – ten hlášení potřebuje */
const TECHNICAL = /mat|tol|drsn|rough|rauh|hran|edge|kant|měř|scale|maß|form|proj|prom|size/iu;
const KEYED = new RegExp(`([\\p{L}_-]+)\\s*=\\s*${Q}`, "gu");

/** jména, která stojí jen v textu příkazů (díl, který ještě nebo vůbec nevznikl; údaje razítka) */
export function scriptNames(script: string): string[] {
  const out = new Set<string>();
  for (const line of script.split(/\r?\n/)) {
    for (const m of line.matchAll(NAMED)) out.add(m[1]);
    if (TITLE.test(line)) for (const m of line.matchAll(KEYED)) if (!TECHNICAL.test(m[1])) out.add(m[2]);
  }
  return [...out];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** soubor v textu: cesta i jméno pryč, přípona zůstane (říká, který převod selhal) */
const FILE = /["„“”]([^"„“”\n]*?)(\.[a-z0-9]{2,5})["“”]|(?<![\p{L}\d.<])(?:[\p{L}\d_.~-]*[\\/])*[\p{L}\d_-]*\p{L}[\p{L}\d_.-]*(\.(?:step|stp|iges|igs|stl|3mf|obj|dxf|dwg|pdf|svg|mcad|mncad|brep|png|jpe?g))(?![\p{L}\d])/giu;

export type NameHider = (text: string) => string;

/**
 * Náhrada jmen. `keep` = slova příkazů: jednoslovné jméno, které je zároveň příkazem („díra“, „kvádr“), se nechá – jinak by
 * z hlášení zmizel sám příkaz. Jména kratší než 2 znaky a čistá čísla se nenahrazují.
 */
export function hideNames(names: Iterable<string>, keep: (word: string) => boolean = () => false): NameHider {
  const list = [...new Set([...names].map((n) => String(n ?? "").replace(/\s+/g, " ").trim()))]
    .filter((n) => n.length >= 2 && !/^[\d\s.,+-]+$/.test(n) && !keep(n))
    .sort((a, b) => b.length - a.length);
  const id = new Map<string, number>();
  // jeden výraz na dávku: u velké sestavy tisíce jmen, hlášení jsou krátká
  const parts: RegExp[] = [];
  for (let i = 0; i < list.length; i += 500) parts.push(new RegExp(`(?<![\\p{L}\\d])(?:${list.slice(i, i + 500).map(esc).join("|")})(?![\\p{L}\\d])`, "gu"));
  return (text) => {
    let t = text.replace(FILE, (_m, _n, e1?: string, e2?: string) => `<soubor>${(e1 ?? e2 ?? "").toLowerCase()}`);
    for (const re of parts)
      t = t.replace(re, (m) => {
        if (!id.has(m)) id.set(m, id.size + 1);
        return `<díl ${id.get(m)}>`;
      });
    return t;
  };
}
