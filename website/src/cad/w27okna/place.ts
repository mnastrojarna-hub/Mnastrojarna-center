/** Kam otevřít panel nad modelem: první volné místo zleva (sloupec po sloupci), aby nezakryl nic z `taken`. */
export type Box = { x: number; y: number; w: number; h: number };
const GAP = 12;
export function freeSpot(area: { w: number; h: number }, size: { w: number; h: number }, taken: Box[]): { x: number; y: number } {
  const hit = (x: number, y: number) => taken.find((t) => x < t.x + t.w + GAP && x + size.w + GAP > t.x && y < t.y + t.h + GAP && y + size.h + GAP > t.y);
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x + size.w <= area.w && y + size.h <= area.h && !hit(x, y);
  const xs = [GAP, ...taken.map((t) => t.x + t.w + GAP)].sort((a, b) => a - b);
  const ys = [GAP, ...taken.map((t) => t.y + t.h + GAP)].sort((a, b) => a - b);
  for (const x of xs) for (const y of ys) if (ok(x, y)) return { x, y };
  // plno: aspoň hlavičku vidět – posunutě vedle posledního panelu
  const n = taken.length;
  return { x: Math.max(0, Math.min(GAP + 28 * n, area.w - size.w)), y: Math.max(0, Math.min(GAP + 28 * n, area.h - size.h, area.h - 80)) };
}
/** totéž od pravého dolního rohu (údaje o výběru – nad řádkem štítků s rozměry) */
export function freeSpotEnd(area: { w: number; h: number }, size: { w: number; h: number }, taken: Box[]): { x: number; y: number } {
  const h = area.h - 36;
  const p = freeSpot({ w: area.w, h }, size, taken.map((t) => ({ ...t, x: area.w - t.x - t.w, y: h - t.y - t.h })));
  return { x: area.w - p.x - size.w, y: Math.max(0, h - p.y - size.h) };
}
