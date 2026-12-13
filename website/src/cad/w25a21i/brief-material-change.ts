/**
 * Vlna 25 kolo 12 (A21, stopa a21i – vyvrácení ověření kola 11, d13 / d14): ZMĚNA MATERIÁLU V ZADÁNÍ.
 *
 * „…, materiál S235. Materiál nově AlMg3.“ / „Werkstoff S235. Werkstoff ändert sich auf 1.4301.“ – dřív platilo každé
 * označení ze zadání (stačila shoda s kterýmkoli), takže model se STARÝM materiálem S235 byl HOTOVO. Teď věta změny
 * (cs „nově / změna / změnit / nahradit / místo / použít“, en „changed / change / switch / now / new / instead / use /
 * replace“, de „neu / jetzt / ändert / geändert / Änderung / statt / ersetzen / wird“) s označením materiálu nahradí
 * dřívější materiál: platí označení za slovem změny, označení za „místo / instead of / statt / from / von / z“ je
 * STARÉ. Model musí mít nový materiál, jinak NESHODA (w25a21f/brief-material.ts – napojení jedním řádkem).
 * Zadání bez věty změny se čte jako dřív (null).
 * Čisté funkce bez jádra.
 */
import { MATERIAL_RES, sameMaterial } from "../w25a21f/brief-material";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
/** slovo změny materiálu (text bez diakritiky; délka zachována pro běžné znaky) */
const CUE = /(?<![\p{L}])(?:nov[eaouy]\w*|zmen\w*|nahrad\w*|misto|namisto|pouzi\w*|changed?|changing|switch\w*|now|new|instead|use[ds]?|replac\w*|neu\w*|jetzt|ander\w*|geander\w*|anderung\w*|statt|anstatt|ersetz\w*|wird|werden)(?![\p{L}])/u;
/** slovo před STARÝM označením */
const OLD = /(?<![\p{L}])(?:misto|namisto|instead\s+of|rather\s+than|statt|anstatt|anstelle\s+von|from|von|z|ze)\s*(?:materialu?\s+|werkstoff\s+|material\s+|oceli?\s+|steel\s+|stahl\s+)?$/u;
const SENT = /(?<=[.!?;])\s+|\n+/u;

const designations = (s: string): { v: string; at: number }[] => {
  const out: { v: string; at: number }[] = [];
  for (const re of MATERIAL_RES)
    for (const m of s.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))) {
      const v = m[0].replace(/^(?:ocel\w*|steel|stahl)\s+/iu, "").trim();
      if (!out.some((x) => sameMaterial(x.v, v))) out.push({ v, at: m.index! });
    }
  return out.sort((a, b) => a.at - b.at);
};

/**
 * platná označení materiálu, když zadání materiál MĚNÍ (poslední změna platí); null = zadání žádnou změnu materiálu nemá
 */
export function currentMaterials(texts: readonly string[]): string[] | null {
  let cur: string[] = [];
  let changed = false;
  for (const t of texts)
    for (const sent of t.split(SENT)) {
      const ds = designations(sent);
      if (!ds.length) continue;
      const f = fold(sent);
      // jen věty, kde je slovo změny; délka textu bez diakritiky se u běžných znaků nemění (indexy sedí)
      if (!CUE.test(f) || f.length !== sent.length) {
        for (const d of ds) if (!cur.some((x) => sameMaterial(x, d.v))) cur.push(d.v);
        continue;
      }
      const fresh = ds.filter((d) => !OLD.test(f.slice(Math.max(0, d.at - 40), d.at))).map((d) => d.v);
      if (!fresh.length) continue;
      cur = fresh;
      changed = true;
    }
  return changed ? cur : null;
}
