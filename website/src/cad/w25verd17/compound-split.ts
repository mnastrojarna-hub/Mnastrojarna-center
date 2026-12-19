/**
 * Vlna 25 kolo 17 (stopa verd, AG17-10 – průzkum agenta kola 17): SLOŽENÁ VĚTA DOPLŇKU „změna rozměru A přidání díry“.
 *
 * „Pokyn zákazníka: desku zkrátit na 90 a přidat druhou díru Ø6 skrz v 80; 30, ostatní beze změny.“ správně provedené
 * (kvádr 90 × 60 × 10 + díra Ø6 v 80; 30) skončilo BLOKOVÁNO „NESHODA 100 ≠ 90“ a „rozměr 90 nepřiřazen“, kdežto samotné
 * „desku zkrátit na 90“ dalo HOTOVO. Obecný parser změn (w25a21n/change-grammar.ts) část „přidat druhou díru Ø6 skrz v 80; 30“
 * nevysvětlí (není to změna vlastnosti, ale nový prvek), proto celou větu nechal beze změny a kanonický přepis „Délka
 * bude 90.“ nevznikl – údaje zadání zůstaly 100 × 60 × 10.
 *
 * Teď: věta, kterou parser nevysvětlí celou, se rozdělí na spojce („a“, „and“, „und“, „sowie“, „a také“, „plus“) před
 * slovesem přidání / vrtání („přidat“, „doplnit“, „vyvrtat“, „add“, „drill“, „hinzufügen“, „ergänzen“, „bohren“) – nebo
 * za ním, když přidání stojí první. Každá část se přepíše samostatně (rozměrová změna na kanonickou větu), část s přidáním
 * zůstane doslova a čtou ji dřívější vzory díry (brief-facts). Nic se nedomýšlí: když žádná část přepis nedá, věta zůstane
 * beze změny (pojistky R23 hlídají zbytek). Čisté funkce bez jádra.
 */
import { foldKeep } from "../w25a21n/change-grammar";

/** sloveso přidání / vrtání nového prvku (text bez diakritiky) */
const ADD = /(?<![\p{L}])(?:prid(?:at|ejte|ej|ani)|dopln(?:it|te|ení|eni)|vyvrt(?:at|ejte|ej)|navrt(?:at|ejte)|add(?:ed|ing)?|drill|hinzufug(?:en|t)|erganz(?:en|t)|zusatzlich|bohren)(?![\p{L}])/u;
/** spojka mezi částmi (volitelná čárka před ní) */
const JOIN = /(?:\s*,)?\s+(?:a\s+take|a\s+navic|a|and\s+also|and|und|sowie|plus)\s+/gu;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const end = (s: string) => (/[.!?]$/u.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** části složené věty (rozdělení jen na spojce, kde aspoň jedna strana přidává prvek a druhá ne); null = nedělit */
export function compoundParts(sentence: string): string[] | null {
  const s = sentence.normalize("NFC");
  const f = foldKeep(s);
  if (!ADD.test(f)) return null;
  // části mezi spojkami jako úseky [od, do) původního textu
  const spans: { a: number; b: number; add: boolean }[] = [];
  let from = 0;
  for (const m of f.matchAll(JOIN)) {
    spans.push({ a: from, b: m.index!, add: false });
    from = m.index! + m[0].length;
  }
  if (!spans.length) return null;
  spans.push({ a: from, b: s.length, add: false });
  for (const x of spans) x.add = ADD.test(f.slice(x.a, x.b));
  // sousední části stejného druhu (přidání / ne) zůstanou spolu – dělí se jen na hranici mezi nimi
  const merged: { a: number; b: number; add: boolean }[] = [];
  for (const x of spans) {
    const last = merged[merged.length - 1];
    if (last && last.add === x.add) last.b = x.b;
    else merged.push({ ...x });
  }
  const out = merged.map((x) => ({ o: s.slice(x.a, x.b).trim(), add: x.add }));
  if (out.length < 2 || out.some((p) => !p.o)) return null;
  return out.map((p) => p.o);
}

/**
 * přepis složené věty: rozměrové části kanonicky (`rewrite` = w25a21n/brief-n.ts rewriteSentence), přidání doslova;
 * null = beze změny (nejde dělit nebo žádná část přepis nedala)
 */
export function compoundRewrite(sentence: string, rewrite: (part: string) => string | null): string | null {
  const parts = compoundParts(sentence);
  if (!parts) return null;
  let any = false;
  const out = parts.map((p) => {
    const r = rewrite(end(p));
    if (r !== null) {
      any = true;
      return r;
    }
    return end(cap(p));
  });
  return any ? out.join(" ") : null;
}
