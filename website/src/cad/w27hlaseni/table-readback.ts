/**
 * Vlna 27: tabulka CSV pohybu a kolizí se po zápisu přečte zpět (řádky a sloupce). Dřív kontrolu neměla, takže vedle ověřeného PDF
 * a kusovníku zůstalo v souhrnu běhu `export=unchecked`, a rada posílala ověřovat výkres, který ověřený byl.
 */
import { tr } from "../i18n";

/** řádky CSV (středník, uvozovky zdvojené, i konec řádku uvnitř buňky) */
export function readCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (q) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') cell += s[++i];
      else q = false;
    } else if (c === '"') q = true;
    else if (c === ";") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      out.push([...row, cell]);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) out.push([...row, cell]);
  return out;
}

/** `keys` = první buňky řádků, které v tabulce být musí (kroky studie), nebo jen jejich počet */
export function checkTableCsv(data: Uint8Array, keys: readonly string[] | number): { ok: boolean; text: string } {
  const [head, ...rows] = readCsv(new TextDecoder().decode(data));
  const want = typeof keys === "number" ? keys : keys.length;
  const have = new Set(rows.map((r) => r[0]));
  const missing = typeof keys === "number" ? Math.max(0, keys - rows.length) : keys.filter((k) => !have.has(k)).length;
  const bad = rows.filter((r) => r.length !== head?.length).length;
  return !head || missing || bad
    ? { ok: false, text: tr("kontrola tabulky CSV: soubor přečtený zpět nesouhlasí – chybí řádků {0}, řádků s jiným počtem sloupců {1}", missing, bad) }
    : { ok: true, text: tr("kontrola tabulky CSV: soubor přečten zpět – řádků {0} z {1}, sloupců {2}", rows.length, Math.max(want, rows.length), head.length) };
}
