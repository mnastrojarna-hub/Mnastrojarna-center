/**
 * Vlna 25 kolo 15 (stopa drw6, PREDANI-CODEX 4.3, A18; ověření kola 14 kap. 10): rada k ⚠ `drawing.overlap` jmenovala
 * interní id kóty („„30“ × čára kóty wtg3eay“) a navržený `výkres upravit wtg3eay odsazení=20` skončil ✗ op.failed
 * („„wtg3eay“ na listu není“) – id listu jsou a1…aN.
 *
 * Teď:
 *  1. Každé interní id kóty v nálezu se přepíše na id listu `aN` – totéž, které přijme `výkres upravit` (id z poznámek listu,
 *     jak je ukládá dokument; Chytrá kóta bez uložené poznámky zůstane popsaná, ale bez příkazu).
 *  2. U překryvu „text kóty × čára / šipka jiné kóty“ MCAD sám zkusí odsazení obou kót (nejdřív kóty, jejíž čára text
 *     přetíná, pak kóty s přeťatým textem) a nabídne KONKRÉTNÍ příkaz `výkres upravit aN odsazení=X`, se kterým překryvů
 *     na listu ubude a tento zmizí – zkouší se stejnou úpravou (`patchAnn`) a stejnou kontrolou (`sheetOverlaps`) jako
 *     příkaz a závěr bloku, takže provedená rada překryv opravdu odstraní. Když žádné odsazení nepomůže, rada to řekne.
 */
import { tr } from "../i18n";
import type { DrawingAnnotation } from "../types";
import type { DrawingResult } from "../drawing";
import type { SheetOverlaps } from "../drawing-overlaps";
import { noteBug } from "../w28hlaseni/quiet";

type Ann = DrawingAnnotation;

/** jednotka kóty listu → id poznámky (`dim:<id>` → `<id>`; Chytrá kóta bez poznámky → null) */
const unitId = (u: string): string | null => (u.startsWith("dim:") ? u.slice(4) : null);

/** interní id kót v textech nálezů → id listu aN (jen poznámky uložené v listu – ty přijme `výkres upravit`) */
export async function withSheetIds(ov: SheetOverlaps, stored: readonly Ann[]): Promise<SheetOverlaps> {
  const { annRef } = await import("../w25e/ann-ids");
  const ids = new Map<string, string>();
  stored.forEach((a, i) => {
    if (a.id) ids.set(a.id, annRef(stored as Ann[], i));
  });
  if (!ids.size) return ov;
  let changed = false;
  const hits = ov.hits.map((h) => {
    // číslo kóty stojí na konci nálezu, u „kóta <id> × pohled“ (vlna 27) před křížkem, u dvou kót na jedné čáře i kóty na
    // razítku na obou stranách – dřív tam zůstalo vnitřní „4o8juo1“, které `výkres upravit` nezná
    const what = h.what.replace(/(\S+)(?=$| × )/g, (m) => {
      const r = ids.get(m);
      if (!r) return m;
      changed = true;
      return r;
    });
    return what === h.what ? h : { ...h, what };
  });
  return changed ? { ...ov, hits } : ov;
}

/** kandidátní velikosti odsazení: celé mm od 4 do nynější + 24 po 2 mm, nejmenší změna napřed */
function candidates(cur: number): number[] {
  const a = Math.round(Math.abs(cur));
  const out: number[] = [];
  for (let v = 4; v <= a + 24; v += 2) if (v !== a) out.push(v);
  return out.sort((x, y) => Math.abs(x - a) - Math.abs(y - a) || x - y); // celé mm – zápis bez desetinné čárky přijme parser v každém jazyce
}

/**
 * Konkrétní příkaz, který překryv text kóty × čára jiné kóty odstraní (null = žádné odsazení nepomůže nebo překryv
 * tohoto druhu není). `res` = spočítaný list (bez poznámek), `anns` = poznámky listu, jak je uloží `výkres upravit`.
 */
export async function overlapFixCommand(res: DrawingResult, anns: readonly Ann[], stored: readonly Ann[] = anns): Promise<{ cmd: string; id: string; offset: number; before: number; after: number } | null> {
  const [{ withAnnotations }, { sheetOverlaps }, { dimTextCrossings }, { patchAnn }, { annRef }] = await Promise.all([import("../drawing"), import("../drawing-overlaps"), import("../drawing-overlaps-dim"), import("../drawing-marks"), import("../w25e/ann-ids")]);
  const list = [...anns];
  const base = withAnnotations(res, list);
  const before = sheetOverlaps(base).total;
  const hits = dimTextCrossings(base);
  if (!hits.length) return null;
  const tried = new Set<string>();
  for (const h of hits.slice(0, 3)) {
    for (const u of [h.by, h.text.u ?? ""]) {
      const id = unitId(u);
      if (!id || tried.has(id)) continue;
      tried.add(id);
      const i = list.findIndex((a) => a.id === id);
      const a = list[i];
      const si = stored.findIndex((x) => x.id === id); // id listu, jak ho přijme `výkres upravit` (uložené poznámky)
      if (i < 0 || si < 0 || a.type !== "dim") continue;
      for (const off of candidates(a.offset)) {
        let next: Ann;
        try {
          next = patchAnn(a, { offset: off });
        } catch (bug0) {
          noteBug(bug0, "overlap-fix.overlapFixCommand");
          break;
        }
        const trial = list.map((x, k) => (k === i ? next : x));
        const tr2 = withAnnotations(res, trial);
        const after = sheetOverlaps(tr2).total;
        const still = dimTextCrossings(tr2).some((x) => x.text.u === h.text.u && x.by === h.by);
        if (!still && after < before) return { cmd: tr("výkres upravit {0} odsazení={1}", annRef(stored as Ann[], si), String(off)), id: annRef(stored as Ann[], si), offset: off, before, after };
      }
    }
  }
  return null;
}

/** doplněk hlášení: konkrétní oprava, nebo poctivě „odsazení nepomůže“ (jen když překryv text × kóta je) */
export function fixNote(fix: Awaited<ReturnType<typeof overlapFixCommand>>, hasTextDim: boolean): string {
  if (fix) return tr("oprava ověřená MCADem: {0} (překryvů na listu {1} → {2})", fix.cmd, fix.before, fix.after);
  return hasTextDim ? tr("odsazení kót tento překryv neodstraní") : ""; // kolo 17a: formát / měřítko jen ověřené (w25k17z/overlap-layout-fix.ts)
}

/** napojení z engine/sheet-eval.ts: id listu v nálezech + ověřená oprava překryvu text × kóta v textu hlášení */
export async function overlapIssueWithFix(ov: SheetOverlaps, res: DrawingResult, anns: readonly Ann[], stored: readonly Ann[]): Promise<string | null> {
  const { overlapIssueText } = await import("../drawing-overlaps");
  const named = await withSheetIds(ov, stored);
  const text = overlapIssueText(named);
  if (!text) return text;
  if (!named.byKind["text-dim"]) {
    // vlna 26 (N19-16): ostatní kolize s id obou objektů a ověřeným přesunem
    const m = await import("../w26vykres/collisions");
    const list = m.collisionNote(m.collisions(res, anns, stored));
    return list ? `${text}; ${list}` : text;
  }
  const note = fixNote(await overlapFixCommand(res, anns, stored), true);
  return note ? `${text}; ${note}` : text;
}
