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
