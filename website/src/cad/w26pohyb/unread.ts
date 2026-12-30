/**
 * AU26-02 (vlna 26): nepřečtený text řádku nikdy neskončí jako OK. Obsluhy příkazů čtou slova samy a co neznají, dřív některé
 * tiše přeskočily (`skica XY: obdélník 40 20, kružnice 8 v 5 5` → deska bez díry, „✓“). Kontrola je společná pro všechny
 * příkazy a nezávisí na tom, jestli si ji obsluha pohlídá: řádek se přečte ještě jednou s přidaným nesmyslem; když se výsledek
 * nezmění, příkaz konec řádku nečte a po jednom se najdou slova a čísla, na kterých výsledek nezávisí (⚠ parse.unused).
 */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
/** slova bez významu, která se v příkazech smějí vynechat (spojky, předložky, jednotky) */
const FILL = new Set(
  "a i s se z ze na v ve do o od k ke po pro podle dle kolem a and with of the to on in by for from at as und mit von zu zum zur auf im um an der die das den dem ein mm cm ks pcs stk stuck dil dilu part teil deg stupnu stupne grad ano yes ja = - – : +".split(" "),
);
const NUM = /^[+-]?\d+(?:[.,]\d+)?$/;
const WORD = "xyzzy";
const NUMBER = "987654.5";
const VOLATILE = new Set(["id", "line", "lines"]);
const norm = (v: unknown) => JSON.stringify(v, (k, x) => (VOLATILE.has(k) ? undefined : x));

type Parsed = { ops: unknown[]; errors: unknown[]; warnings?: unknown[] };

/** nepřečtená slova a čísla řádku v pořadí zápisu; `parse` = čtečka jednoho řádku bez této kontroly */
export function unreadTokens(line: string, parse: (line: string) => Parsed): string[] {
  if (line.length > 4000 || /\bdata:[\w/+.-]+;/.test(line)) return []; // vložený soubor / velmi dlouhá data
  const read = (l: string): string | null => {
    const p = parse(l);
    return p.errors.length || p.warnings?.length ? null : norm(p.ops);
  };
  const base = read(line);
  if (base === null) return [];
  const toks = [...line.matchAll(/"[^"]*"|[^\s"]+/g)].map((m) => ({ s: m[0], i: m.index })).slice(1);
  const ignored = (t: { s: string; i: number }): string | null => {
    const bare = t.s.replace(/^[,;()[\]]+|[,;()[\]]+$/g, "");
    if (!bare || bare === '""' || FILL.has(fold(bare))) return null;
    // číslo dvěma různými hodnotami – souřadnice směru (konec oblouku středem) na velikosti nezávisí, na znaménku ano
    const subs = bare.startsWith('"') ? [`"${WORD}"`] : NUM.test(bare) ? [NUMBER, "-3.25"] : [WORD];
    const at = t.i + t.s.indexOf(bare);
    return subs.every((x) => read(line.slice(0, at) + x + line.slice(at + bare.length)) === base) ? bare : null;
  };
  if (!toks.length) return [];
  // příkaz, který svůj konec čte (nesmysl na konci odmítne nebo změní výsledek, poslední slovo má vliv), dál neprověřovat
  if (read(`${line} ${WORD}`) !== base && read(`${line} ${NUMBER}`) !== base && ignored(toks[toks.length - 1]) === null) return [];
  return toks.slice(-60).map(ignored).filter((x): x is string => x !== null);
}

const known = new Map<string, string[]>();
const KNOWN_MAX = 5000;
/** `unreadTokens` s pamětí: skript se za běhu čte víckrát celý (kontrola, běh, body pokračování) a u 1000 řádků trvala 10 s (RZ28-08) */
export function unreadOnce(line: string, inBlock: boolean, parse: (line: string) => Parsed): string[] {
  const key = `${inBlock ? 1 : 0}${line}`;
  let x = known.get(key);
  if (!x) {
    x = unreadTokens(line, parse);
    if (known.size >= KNOWN_MAX) known.clear();
    known.set(key, x);
  }
  return x;
}

/**
 * Entity skici na řádku: odděluje je středník; čárka, za kterou začíná další entita (`obdélník 40 20, kružnice 8 v 5 5`), se čte
 * stejně – jiný význam mít nemůže. Čárka mezi čísly (desetinná, souřadnice) řádek nedělí.
 */
export function splitEntities(text: string, isEntity: (word: string) => boolean): string[] {
  return text
    .split(";")
    .flatMap((part) => {
      const out: string[] = [];
      let from = 0;
      for (const m of part.matchAll(/,\s*(?=(\p{L}[\p{L}-]*))/gu)) {
        if (!isEntity(m[1])) continue;
        out.push(part.slice(from, m.index));
        from = m.index + m[0].length;
      }
      return [...out, part.slice(from)];
    })
    .map((s) => s.trim())
    .filter(Boolean);
}
