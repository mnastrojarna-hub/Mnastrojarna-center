/**
 * Vlna 25 kolo 7 (A21, stopa a21d – P2 ověření kola 6): ZÁVIT ze zadání proti modelu. Dřív se závit („závit M8 hloubka 10
 * v 40; 25“) ze zadání nečetl vůbec – správný model i M10 / hloubka 6 / hladká díra dávaly stejné K POTVRZENÍ.
 *
 * Porovnává se s prvky stromu (díra se závitem, `thread`, `threadDepth`, `depth`), ne s textem:
 *  - označení: M8 = M8×1,25 (hrubé stoupání), M10×1,25 ≠ M10; jiný závit / díra bez závitu = NESHODA,
 *  - hloubka: „hloubka závitu 10“ = délka závitu (threadDepth, chybí-li = hloubka díry), „hloubka díry 14“ / „vrtání 14“ =
 *    hloubka vrtání, „hloubka 10“ bez upřesnění = hloubka závitu; „skrz“ = díra skrz. Jiná hodnota = NESHODA.
 * Počet a polohy kontroluje měření děr (brief-geom.ts). Čistá funkce bez jádra.
 */
import { threadByName } from "../defaults";
import { tr } from "../i18n";
import type { Feature } from "../types";
import type { BriefHole } from "../w25a21/brief-facts";

const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

/** klíč závitu „M10×1,25“ (stoupání z tabulky, když chybí) */
export function threadKey(name: string): string {
  const t = threadByName(name);
  return t ? `M${t.d}x${t.pitch}` : name.trim().toUpperCase().replace(/\s+/g, "").replace(/×/g, "X").replace(/,/g, ".");
}

type TH = Extract<Feature, { type: "hole" }>;

/** nálezy závitu jedné díry zadání (prázdné = závit sedí) */
export function threadFindings(bh: BriefHole, features: readonly Feature[]): { kind: "mismatch"; text: string }[] {
  if (!bh.thread) return [];
  const holes = features.filter((f): f is TH => !f.suppressed && f.type === "hole");
  const threaded = holes.filter((f) => !!f.thread);
  const want = threadKey(bh.thread);
  const name = bh.thread.replace(/x/g, "×");
  const same = threaded.filter((f) => threadKey(f.thread!) === want);
  if (!same.length) {
    if (threaded.length) return [{ kind: "mismatch", text: tr("závit {0} ze zadání: model má {1}", name, [...new Set(threaded.map((f) => f.thread!))].join(", ")) }];
    return [{ kind: "mismatch", text: tr("závit {0} ze zadání v modelu není (díra bez závitu)", name) }];
  }
  const out: { kind: "mismatch"; text: string }[] = [];
  const f = same[0];
  const through = !(f.depth > 0);
  const td = f.threadDepth ?? (through ? undefined : f.depth);
  if (bh.through && !through) out.push({ kind: "mismatch", text: tr("závit {0}: díra je slepá (hloubka {1}), zadání: skrz", name, fmt(f.depth)) });
  const tw = bh.tdepth ?? bh.depth;
  if (tw !== undefined) {
    if (td === undefined) out.push({ kind: "mismatch", text: tr("hloubka závitu {0}: model skrz, zadání {1}", name, fmt(tw)) });
    else if (!eq(td, tw)) out.push({ kind: "mismatch", text: tr("hloubka závitu {0}: model {1}, zadání {2}", name, fmt(td), fmt(tw)) });
  }
  if (bh.ddepth !== undefined) {
    if (through) out.push({ kind: "mismatch", text: tr("hloubka díry závitu {0}: model skrz, zadání {1}", name, fmt(bh.ddepth)) });
    else if (!eq(f.depth, bh.ddepth)) out.push({ kind: "mismatch", text: tr("hloubka díry závitu {0}: model {1}, zadání {2}", name, fmt(f.depth), fmt(bh.ddepth)) });
  }
  return out;
}
