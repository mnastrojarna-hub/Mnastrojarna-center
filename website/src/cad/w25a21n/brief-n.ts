/**
 * Vlna 25 kolo 16b (A21, stopa a21n): KANONICKÝ PŘEPIS věty změny podle obecného parseru (w25a21n/change-grammar.ts).
 *
 * Věta, kterou parser vysvětlí CELOU (každá část má prvek, vlastnost a hodnotu, nebo je odkaz na starou hodnotu, třída
 * tolerance, „beze změny“), se před čtením údajů zadání nahradí krátkými větami v jediném tvaru, který čtou dřívější vzory
 * jednoznačně (w25a21f/brief-set.ts, w25a21/brief-change.ts, w25a21g/brief-general.ts):
 *   - rozměr dílu: „Šířka bude 45.“, „Délku zmenšit o 15 mm.“, „Tloušťku zvětšit o 50 %.“ (poměr = procenta),
 *   - průměr díry: „Středovou díru změnit z Ø40 na Ø42.“ (známá stará hodnota), „Průměr středové díry bude 42.“,
 *     „Průměr díry zvětšit o 25 %.“; pro kontrolu uložení (`fit`) „… bude Ø42 H7.“,
 *   - posun: „Díru posunout o 10 mm doleva.“ (každý směr zvlášť), střed: „Díru posunout na 75; 40.“ (střed z údajů zadání).
 * Věta, kterou parser nevysvětlí celou, zůstává beze změny (čtou ji dřívější vzory, pojistky R23 hlídají zbytek).
 * Doslovné zadání v deníku, zprávě a výpisech zůstává, jak ho napsal uživatel. Idempotentní (kanonická věta se znovu
 * přepíše na sebe). `ctx` = dřívější zadání téže zakázky (doplněk zadání: střed desky z původního zadání).
 */
import { parseSentence, type Change, type Prop } from "./change-grammar";
import { briefFacts } from "../w25a21/brief-facts";
import { compoundRewrite } from "../w25verd17/compound-split"; // kolo 17 (verd, AG17-10): „zkrátit na 90 a přidat díru …“

const SENTS = /(?<=[.!?])\s+(?=\S)/u;
/** zkratka před tečkou („Rev. B:“, „Nr.“, „č.“) větu nekončí */
function pieces(t: string): string[] {
  const out: string[] = [];
  let carry = "";
  for (const p of t.split(SENTS)) {
    const q = carry ? `${carry} ${p}` : p;
    if (/(?:^|\s)(?:rev|pos|nr|no|č|ca|cca|tj|tzv|bzw|vgl|obr|fig|abb|z\.\s?b|e\.\s?g|i\.\s?e)\.$/iu.test(q.trim()) || /^\p{L}{1,3}\.$/u.test(p.trim())) {
      carry = q;
      continue;
    }
    out.push(q);
    carry = "";
  }
  if (carry) out.push(carry);
  return out;
}

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");
const ACC: Record<Exclude<Prop, "dia">, string> = { len: "Délku", width: "Šířku", thick: "Tloušťku", height: "Výšku", depth: "Hloubku" };
const NOM: Record<Exclude<Prop, "dia">, string> = { len: "Délka", width: "Šířka", thick: "Tloušťka", height: "Výška", depth: "Hloubka" };
const up = (x: number) => (x > 0 ? "zvětšit" : "zmenšit");

/** střed desky z údajů zadání před větou (kvádr od rohu: L/2; W/2, kotouč: 0; 0) */
function centerOf(before: readonly string[]): [number, number] | null {
  const texts = before.filter((t) => t.trim());
  if (!texts.length) return null;
  const f = briefFacts(texts);
  const box = f.tuples.find((t) => t.vals.length >= 2 && t.vals.every((v) => !v.dia));
  if (box) return [box.vals[0].v / 2, box.vals[1].v / 2];
  if (f.tuples.some((t) => t.vals[0]?.dia)) return [0, 0];
  return null;
}

/** kanonické věty jedné změny; null = nejde zapsat (větu nechat beze změny) */
function canon(c: Change, fitMode: boolean, center: () => [number, number] | null): string[] | null {
  if (c.prop === "pos") {
    const who = `Díru${c.holeDia !== undefined ? ` Ø${fmt(c.holeDia)}` : ""}`;
    if (c.val.k === "center") {
      const p = center();
      return p ? [`${who} posunout na ${fmt(p[0])}; ${fmt(p[1])}.`] : null;
    }
    if (c.val.k !== "move") return null;
    const [dx, dy] = c.val.by;
    const out: string[] = [];
    if (dx) out.push(`${who} posunout o ${fmt(Math.abs(dx))} mm ${dx > 0 ? "doprava" : "doleva"}.`);
    if (dy) out.push(`${who} posunout o ${fmt(Math.abs(dy))} mm ${dy > 0 ? "nahoru" : "dolů"}.`);
    return out;
  }
  if (c.prop === "dia") {
    if (c.feat !== "hole") return null;
    const q = c.center ? "středové " : "";
    const Who = c.center ? "Středovou díru" : "Díru";
    const fit = fitMode && c.fit ? ` ${c.fit}` : "";
    const from = c.val.k === "abs" && c.val.was !== undefined ? c.val.was : c.holeDia;
    let to: number | null = null;
    if (c.val.k === "abs") to = c.val.v;
    else if (from !== undefined && c.val.k === "rel") to = from + c.val.d;
    else if (from !== undefined && c.val.k === "mul") to = from * c.val.m;
    if (to !== null && from !== undefined) return [`${Who} změnit z Ø${fmt(from)} na Ø${fmt(to)}${fit}.`];
    if (to !== null) return [fitMode ? `Průměr ${q}díry bude Ø${fmt(to)}${fit}.` : `Průměr ${q}díry bude ${fmt(to)}.`];
    if (c.val.k === "rel") return [`Průměr ${q}díry ${up(c.val.d)} o ${fmt(Math.abs(c.val.d))} mm.`];
    if (c.val.k === "mul") return c.val.m === 1 ? [] : [`Průměr ${q}díry ${up(c.val.m - 1)} o ${fmt(Math.abs(c.val.m - 1) * 100)} %.`];
    return null;
  }
  const p = c.prop;
  if (c.val.k === "abs") return [`${NOM[p]} bude ${fmt(c.val.v)}.`];
  if (c.val.k === "rel") return [`${ACC[p]} ${up(c.val.d)} o ${fmt(Math.abs(c.val.d))} mm.`];
  if (c.val.k === "mul") return c.val.m === 1 ? [] : [`${ACC[p]} ${up(c.val.m - 1)} o ${fmt(Math.abs(c.val.m - 1) * 100)} %.`];
  return null;
}

/** přepis jedné věty; null = beze změny */
export function rewriteSentence(s: string, fitMode = false, before: () => readonly string[] = () => []): string | null {
  const p = parseSentence(s);
  if (!p || !p.complete || !p.changes.length) return null;
  let memo: [number, number] | null | undefined;
  const center = () => (memo === undefined ? (memo = centerOf(before())) : memo);
  const out: string[] = [];
  for (const c of p.changes) {
    const xs = canon(c, fitMode, center);
    if (!xs) return null;
    out.push(...xs);
  }
  // otevřené části (slovo změny bez hodnoty) zůstávají doslova – pojistka R23 je ocituje
  out.push(...p.open.map((o) => (/[.!?]$/u.test(o) ? o : `${o}.`)));
  return out.join(" ");
}

/** přepis textu zadání (`ctx` = dřívější zadání téže zakázky; `fitMode` = text pro kontrolu uložení) */
export function briefN(text: string, ctx: readonly string[] = [], fitMode = false): string {
  const ps = pieces(text);
  let changed = false;
  const out = ps.map((s, i) => {
    const before = () => [...ctx, ps.slice(0, i).join(" ")];
    const r = rewriteSentence(s, fitMode, before) ?? compoundRewrite(s, (part) => rewriteSentence(part, fitMode, before));
    if (r === null) return s;
    changed = true;
    return r;
  });
  return changed ? out.join(" ") : text;
}
