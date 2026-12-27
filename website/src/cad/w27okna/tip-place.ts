type Box = { x: number; y: number; w: number; h: number };
/** Kam dát nápovědu u kurzoru, aby nezakryla naměřené hodnoty ani ovládání (`keep`) a vešla se celá: první volné místo kolem kurzoru, jinak nejbližší volné. */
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
  const inside = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x + w <= area.w && p.y + h <= area.h;
  const near = spots.find((p) => inside(p) && free(p));
  if (near) return near;
  // stísněné místo (telefon): projít celou plochu, řádky po 4 px a v nich i místa těsně vedle překážek
  let best: { x: number; y: number; d: number } | null = null;
  const xs = [cx, 4, area.w - w - 4, ...keep.flatMap((k) => [k.x - w - 5, k.x + k.w + 5])];
  for (let y = 4; y + h <= area.h - 4; y += 4)
    for (const x of xs) {
      const d = Math.hypot(x + w / 2 - at.x, y + h / 2 - at.y);
      if (d > h / 2 + 12 && (!best || d < best.d) && inside({ x, y }) && free({ x, y })) best = { x, y, d };
    }
  return best ?? { x: Math.max(0, Math.min(spots[0].x, area.w - w)), y: Math.max(0, Math.min(spots[0].y, area.h - h)) };
}
