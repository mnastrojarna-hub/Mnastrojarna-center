/**
 * Vlna 26, stopa M1 (M26-08, A15 / A21): POČET OPAKOVANÝCH PRVKŮ ZE ZADÁNÍ, které nejsou díry. Zadání „kolo Ø200 × 20, 16 lopatek“
 * s modelem bez jediné lopatky prošlo jako HOTOVO – počet lopatek, žeber a drážek nikdo s modelem neporovnal. Tvar lopatky MCAD
 * neposoudí (dál platí mez A15), počet ale ano: pole, zrcadlení nebo stejně mnoho samostatných prvků. Není-li → K POTVRZENÍ.
 * Čistá funkce bez jádra; model s importem se neposuzuje (počet v historii není).
 */
import { tr } from "../i18n";
import type { CadDoc, Feature } from "../types";
import type { BriefVerdict } from "../w25gui/brief-check";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const WORDS = String.raw`lopat\w*|blades?|vanes?|(?:lauf|leit)?schaufel\w*|zebr\w*|zeber|ribs?|rippen?|draz(?:ek|k[ayuo]\w*)|grooves?|slots?|nuten?`;
const COUNT = new RegExp(String.raw`(?<![\d.,;×x/-]|\d\s?[×x]\s?)(\d{1,3})\s*(?:[×x]\s*|ks\s+|kusu\s+|pcs\s+)?(?:(?!(?:s|se|a|with|and|mit|und)\s)\p{L}+\s+){0,2}?(${WORDS})(?![\p{L}])`, "gu");

/** „délka 120 s drážkou“: číslo před spojkou není počet drážek (vlna 28, AG28-02); počty lopatek, žeber a drážek v zadání (slovo, jak je napsané) */
export function briefRepeats(briefs: readonly string[]): { n: number; word: string }[] {
  const out: { n: number; word: string }[] = [];
  for (const t of briefs) {
    const f = fold(t);
    for (const m of f.matchAll(COUNT)) {
      const n = Number(m[1]);
      const at = m.index! + m[0].length - m[2].length;
      const word = f.length === t.length ? t.slice(at, at + m[2].length) : m[2];
      if (n >= 2 && !out.some((x) => x.n === n && fold(x.word) === m[2])) out.push({ n, word });
    }
  }
  return out;
}

/** kolikrát se v modelu opakuje prvek, který není díra (pole, zrcadlení, samostatné prvky, obrysy skici, data rozšíření); null = import */
export function modelRepeats(fs: readonly Feature[]): Set<number> | null {
  const live = fs.filter((f) => !f.suppressed);
  if (live.some((f) => f.type === "import")) return null;
  const out = new Set<number>();
  const by = new Map(live.map((f) => [f.id, f] as const));
  const size = new Map<string, number>();
  const kinds = new Map<string, number>();
  const bump = (k: string, n: number) => {
    const v = (kinds.get(k) ?? 0) + n;
    kinds.set(k, v);
    for (let i = 1; i <= Math.min(v, 200); i++) if (i === v || i === n) out.add(i);
  };
  for (const f of live) {
    if (f.type === "pattern") {
      const src = [f.featureId, ...(f.featureIds ?? [])].map((id) => by.get(id)).filter((x): x is Feature => !!x);
      if (src.length && src.every((x) => x.type === "hole")) continue;
      const n = "count" in f ? Math.round(f.count) * Math.max(1, Math.round(("count2" in f && f.count2) || 1)) - (f.skip?.length ?? 0) : 0;
      const total = n * (size.get(f.featureId) ?? 1);
      size.set(f.id, total);
      out.add(n).add(total);
      bump("pattern", total);
    } else if (f.type === "sketch") {
      const n = f.entities.filter((e) => !e.construction).length;
      out.add(n).add(n / 4); // uzavřené obrysy z úseček (čtyřúhelníky)
    } else if (f.type === "ext") {
      for (const v of Object.values(f.data ?? {})) if (typeof v === "number") out.add(Math.round(v));
      bump(`ext:${f.ext}`, 1);
    } else if (f.type === "mirror") {
      for (const v of [...kinds.values()]) out.add(2 * v);
    } else if (f.type !== "hole") bump(f.type, 1);
  }
  return out;
}

export function repeatVerdict(v: BriefVerdict, briefs: readonly string[], doc: Pick<CadDoc, "features" | "kind">): void {
  const want = briefRepeats(briefs);
  if (!want.length || doc.kind === "assembly") return;
  const have = modelRepeats(doc.features);
  if (!have) return;
  for (const w of want) {
    if (have.has(w.n)) continue;
    v.open.push(tr("K POTVRZENÍ (A21): zadání chce {0} {1}, v modelu ale není pole ani {0} opakovaných prvků – domodeluj je (prvek a pole kruhové {0}), nebo rozdíl potvrdí zákazník (R23)", w.n, w.word));
    v.pending += 1;
  }
}
