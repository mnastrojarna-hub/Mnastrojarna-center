/**
 * Vlna 25 kolo 11 (stopa drw – cizí agent kola 10, T02 / Z1): tabulka „Kóty k potvrzení zákazníkem“ (id r23) nesmí vytlačit
 * kóty z listu. Dřív měla vždy šířku razítka (180 mm) a hledala místo jen v pěti pevných polohách; na A4 se žádná nevešla,
 * list s tabulkou „přes pohled“ nesl ⚠ a výběr rozvržení Chytrých kót (drawing-dims.ts `rank`: nejdřív bez varování) proto
 * dal přednost rozvržení, ve kterém celková kóta 60 „nevešla se“ (✗ drawing.dims-incomplete).
 *
 * Teď se místo hledá postupně:
 *  1. s odstupem od pohledů a tabulek (místo pro kóty kolem pohledů, DIM_ROOM), v plné šířce a pak užší (řádky se zalomí);
 *  2. totéž bez odstupu;
 *  3. mřížkou po celém listu (shora dolů, zleva doprava) – nejdřív s odstupem, pak bez;
 * razítko je vždy obsazené (dřív poloha „levý dolní roh“ ležela přes razítko). Nevejde-li se nikam, zůstane první poloha
 * a list ohlásí ⚠ (žádné tiché přetečení).
 */
export type FitRect = { x: number; y: number; w: number; h: number };

/** odstup tabulky od pohledů a tabulek [mm] – kóty kolem pohledů (Chytré kóty dávají 10–24 mm) */
export const DIM_ROOM = 14;
/** nejmenší šířka tabulky [mm] – užší by text zalomil na příliš mnoho řádků */
const MIN_W = 60;
const hit = (a: FitRect, b: FitRect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const grow = (r: FitRect, m: number): FitRect => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });

/** šířky k vyzkoušení: plná (razítko), pak užší po krocích až k MIN_W */
export function legendWidths(full: number): number[] {
  const out = [full];
  for (const w of [150, 120, 100, 80, MIN_W]) if (w < full - 1e-6) out.push(w);
  return out;
}

/**
 * poloha tabulky: `heightOf(w)` = výška tabulky při šířce w (zalomení řádků), `cands(w, h)` = upřednostněné polohy
 * (nad razítkem, vlevo od razítka, rohy). Vrátí obdélník, šířku a zda je volný.
 */
export function fitLegend(o: { title: FitRect; frame: FitRect; busy: readonly FitRect[]; full: number }, heightOf: (w: number) => number, cands: (w: number, h: number) => FitRect[]): { rect: FitRect; free: boolean } {
  const f = o.frame;
  const inFrame = (r: FitRect) => r.x >= f.x + 1e-6 && r.y >= f.y + 1e-6 && r.x + r.w <= f.x + f.w - 1e-6 && r.y + r.h <= f.y + f.h - 1e-6;
  const freeWith = (m: number) => (r: FitRect) => inFrame(r) && !hit(r, o.title) && !o.busy.some((b) => hit(r, grow(b, m)));
  const widths = legendWidths(o.full);
  const sized = widths.map((w) => ({ w, h: heightOf(w) }));
  for (const m of [DIM_ROOM, 0]) {
    const ok = freeWith(m);
    for (const { w, h } of sized) {
      const r = cands(w, h).find(ok);
      if (r) return { rect: r, free: true };
    }
  }
  for (const m of [DIM_ROOM, 0]) {
    const ok = freeWith(m);
    for (const { w, h } of sized) {
      for (let y = f.y + f.h - 4 - h; y >= f.y + 4 - 1e-6; y -= 5) {
        for (let x = f.x + 4; x + w <= f.x + f.w - 4 + 1e-6; x += 5) {
          const r = { x, y, w, h };
          if (ok(r)) return { rect: r, free: true };
        }
      }
    }
  }
  const { w, h } = sized[0];
  return { rect: cands(w, h)[0], free: false };
}
