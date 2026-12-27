/** Kam otevřít panel nad modelem: první volné místo zleva (sloupec po sloupci), aby nezakryl nic z `taken`. */
export type Box = { x: number; y: number; w: number; h: number };
const GAP = 12;
export function freeSpot(area: { w: number; h: number }, size: { w: number; h: number }, taken: Box[]): { x: number; y: number; h?: number } {
  let h = size.h;
  const hit = (x: number, y: number) => taken.find((t) => x < t.x + t.w + GAP && x + size.w + GAP > t.x && y < t.y + t.h + GAP && y + h + GAP > t.y);
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x + size.w <= area.w && y + h <= area.h && !hit(x, y);
  const xs = [GAP, ...taken.map((t) => t.x + t.w + GAP)].sort((a, b) => a - b);
  const ys = [GAP, ...taken.map((t) => t.y + t.h + GAP)].sort((a, b) => a - b);
  // vysoký panel se nevejde celý: radši kratší (obsah se posouvá) než pod jiným oknem
  for (const k of [1, 0.75, 0.5, 0.3]) {
    h = Math.min(size.h, k < 1 ? area.h * k : size.h);
    for (const x of xs) for (const y of ys) if (ok(x, y)) return h < size.h ? { x, y, h } : { x, y }; // `h` = na víc tu místo není
  }
  // plno: aspoň hlavičku vidět – posunutě vedle posledního panelu
  const n = taken.length;
  return { x: Math.max(0, Math.min(GAP + 28 * n, area.w - size.w)), y: Math.max(0, Math.min(GAP + 28 * n, area.h - size.h, area.h - 80)) };
}
/** totéž od pravého dolního rohu (údaje o výběru – nad řádkem štítků s rozměry) */
export function freeSpotEnd(area: { w: number; h: number }, size: { w: number; h: number }, taken: Box[]): { x: number; y: number; h?: number } {
  const h = area.h - 36;
  const p = freeSpot({ w: area.w, h }, size, taken.map((t) => ({ ...t, x: area.w - t.x - t.w, y: h - t.y - t.h })));
  const own = p.h ?? size.h;
  return { x: area.w - p.x - size.w, y: Math.max(0, h - p.y - own), ...(p.h ? { h: p.h } : {}) };
}
