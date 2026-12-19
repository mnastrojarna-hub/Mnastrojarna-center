/**
 * Vlna 25 kolo 13 (A21, stopa a21j – cizí agent kola 12, T05 „změna na pokyn“): DOPLNĚK ZADÁNÍ.
 *
 * Dřív měl agent pro pokyn zákazníka ke změně hotového dílu jen druhé `zadání "…"` = PŘEPIS zadání → ⚠ kit.brief-changed
 * a trvale K POTVRZENÍ („změnu zadání potvrdí zákazník; agent ji sám potvrdit nesmí“) – správně provedená změna na pokyn
 * nikdy nedošla do HOTOVO a dokumentace jinou cestu neměla. Teď je jednoznačná cesta:
 *
 *   `zadání doplnit "pokyn zákazníka doslova"` (EN `brief amend "…"`, DE `vorgabe ergänzen "…"`)
 *
 *  - doplněk JEN PŘIDÁVÁ: zapíše se za zadání zakázky jako další text, původní text zadání zůstává celý (nic se nemaže);
 *    změna v doplňku („zvětšit z Ø40 na Ø42“, „o 10 mm doprava“, „Platte 2 mm dicker“) se čte jako změna zadání a model ji
 *    musí mít (jinak NESHODA → BLOKOVÁNO); zopakované nezměněné údaje („ostatní beze změny (4× Ø10 …)“) nic nepřidají;
 *  - doslovné znění doplňku je v podepsané předávací zprávě v oddílu „Změny zadání“ („doplněk zadání č. 1 (doslova): …“),
 *    takže ho uživatel vždy vidí; po splnění = HOTOVO;
 *  - doplněk bez dřívějšího zadání = ✗ (není co doplnit – zapiš zadání);
 *  - přepis zadání druhým `zadání "…"` dál zůstává K POTVRZENÍ (w25a21h/brief-guard.ts).
 * Čisté funkce bez jádra; napojení krátkými řádky v w25gui/brief-check.ts, brief-op.ts, w25a21g/brief-diff.ts a brief-change-op.ts.
 */
import { tr } from "../i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const HEADS = new Set(["zadání", "zadani", "brief", "vorgabe"].map(fold));
/** druhé slovo doplňku (cs / en / de) */
const AMEND = new Set(["doplnit", "doplněk", "doplnek", "doplň", "dopln", "amend", "addendum", "ergänzen", "ergaenzen", "ergänzung", "ergaenzung", "nachtrag"].map(fold));

export type AmendCmd = { op: "brief"; text: string; amend: true };

/** `zadání doplnit "text"` → doplněk; jiný řádek → null; doplněk bez textu v uvozovkách = chyba s ukázkou */
export function parseAmendLine(line: string): AmendCmd | null {
  const t = line.trim();
  const w = t.split(/\s+/);
  if (!HEADS.has(fold(w[0] ?? "")) || !AMEND.has(fold(w[1] ?? ""))) return null;
  const m = /^\S+\s+\S+\s+(?:"([^"]*)"|„([^“”]*)[“”])\s*$/.exec(t);
  const text = (m?.[1] ?? m?.[2] ?? "").trim();
  if (!m || !text) throw new Error(tr('zadání doplnit: pokyn zákazníka patří do uvozovek, doslova – zadání doplnit "Pokyn zákazníka: díru zvětšit z Ø8 na Ø10, ostatní beze změny."'));
  return { op: "brief", text, amend: true };
}

/**
 * texty zadání zakázky z řádků deníku: `zadání` = zadání, `zadání doplnit` = doplněk posledního zadání (samostatný text
 * HNED ZA ním – údaje se slučují jako u pozdějšího textu: tatáž skupina děr / tytéž rozměry s jedním změněným členem se
 * přepíší, nová skupina přibude, nic se nesčítá dvakrát). `parse` = rozbor řádku (brief-check.ts `parseBriefLine`).
 *  - `texts` = zadání i doplňky v pořadí (pro kontrolu modelu),
 *  - `origs` = jen zadání (pro přepis zadání – brief-guard; doplněk přepisem není),
 *  - `amends` = doplňky s textem zadání před nimi (oddíl Změny zadání).
 * Doplněk bez dřívějšího zadání se nepočítá (nic nedoplní); tentýž řádek zapsaný znovu (opakovaný běh) jen jednou.
 */
export function briefsOfLines(lines: readonly string[], parse: (l: string) => { text: string; amend?: true } | null): { texts: string[]; origs: string[]; amends: { text: string; before: string[] }[] } {
  const key = (t: string) => t.replace(/\s+/g, " ").trim();
  const texts: string[] = [];
  const origs: string[] = [];
  const amends: { text: string; before: string[] }[] = [];
  const seen = new Set<string>();
  for (const l of lines) {
    let c: { text: string; amend?: true } | null = null;
    try {
      c = parse(l.trim());
    } catch {
      c = null;
    }
    if (!c) continue;
    const k = `${c.amend ? "A" : "Z"}|${key(c.text)}`;
    if (seen.has(k)) continue;
    if (c.amend && !origs.length) continue;
    seen.add(k);
    if (c.amend) amends.push({ text: c.text, before: [...texts] });
    else origs.push(c.text);
    texts.push(c.text);
  }
  return { texts, origs, amends };
}

/** řádky oddílu „Změny zadání“: doslovné znění doplňků a hodnoty, které doplněk změnil (`diff` = brief-diff.ts changeDiff) */
export const amendLines = (amends: readonly { text: string; before: string[] }[], diff: (before: string[], text: string) => string[]): string[] =>
  amends.map((a, i) => {
    const ch = diff(a.before, a.text);
    return ch.length ? tr("doplněk zadání č. {0} (pokyn zákazníka, doslova): „{1}“ – mění: {2}", i + 1, a.text, ch.join("; ")) : tr("doplněk zadání č. {0} (pokyn zákazníka, doslova): „{1}“", i + 1, a.text);
  });
