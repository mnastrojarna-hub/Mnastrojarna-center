/** Kam dát nápovědu u kurzoru, aby nezakryla naměřené hodnoty (`keep`): první volné místo kolem kurzoru, jinak co nejdál od hodnot. */
type Box = { x: number; y: number; w: number; h: number };
export function tipSpot(at: { x: number; y: number }, size: { w: number; h: number }, area: { w: number; h: number }, keep: Box[]): { x: number; y: number } {
  const { w, h } = size;
  const cx = Math.max(4, Math.min(at.x - w / 2, area.w - w - 4));
  const spots = [
    { x: at.x + 14, y: at.y + 16 },
    { x: at.x + 14, y: at.y - h - 14 },
    { x: at.x - w - 14, y: at.y + 16 },
    { x: at.x - w - 14, y: at.y - h - 14 },
    ...[1, 2, 3, 4].flatMap((k) => [{ x: cx, y: at.y + 16 + k * 26 }, { x: cx, y: at.y - h - 14 - k * 26 }]),
  ];
  const free = (p: { x: number; y: number }) => !keep.some((k) => p.x < k.x + k.w + 4 && p.x + w + 4 > k.x && p.y < k.y + k.h + 4 && p.y + h + 4 > k.y);
  if (!keep.length) return spots[0];
  const inside = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x + w <= area.w && p.y + h <= area.h;
  return spots.find((p) => inside(p) && free(p)) ?? spots.find(free) ?? spots[0];
}
