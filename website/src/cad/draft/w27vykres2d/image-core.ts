/** Podložený obrázek – data a kreslení bez vazby na příkazy (používá plátno, tisk, PDF i zápis DWG / DXF). */
import type { DraftBase, DraftModel, Vec2 } from "../model";

export interface DImage extends DraftBase {
  type: "image";
  /** levý dolní roh a vektory celé šířky a výšky (posun, otočení, zrcadlení, měřítko i jen v jedné ose) */
  p: Vec2;
  u: Vec2;
  v: Vec2;
  /** data:image/jpeg;base64,… */
  src: string;
  name?: string;
  /** zesvětlení 0–90 % (čáry přes fotku jsou pak čitelné) */
  fade?: number;
}
declare module "../model" {
  interface DraftEntityMap {
    image: DImage;
  }
}

export const B64 = /^data:image\/jpeg;base64,/;
export function jpegBytes(src: string): Uint8Array {
  const s = atob(src.replace(B64, ""));
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o;
}
/** rozměr a počet barev z hlavičky JPEG; null = není to JPEG */
export function jpegSize(b: Uint8Array): { w: number; h: number; n: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8], n: b[i + 9] };
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}

const img = new Map<string, HTMLImageElement>();
/** načtený obrázek pro plátno; `ready` se zavolá, až se dočte */
export function loadedImage(src: string, ready?: () => void): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let i = img.get(src);
  if (!i) {
    i = new Image();
    i.src = src;
    img.set(src, i);
    if (img.size > 12) img.delete(img.keys().next().value!);
  }
  if (i.complete && i.naturalWidth) return i;
  if (ready) i.addEventListener("load", ready, { once: true });
  return null;
}
/** kreslení obrázku: tři rohy v bodech plátna (levý dolní, konec šířky, konec výšky) */
export function paintImage(ctx: CanvasRenderingContext2D, i: HTMLImageElement, a: Vec2, b: Vec2, c: Vec2, fade: number) {
  ctx.save();
  ctx.globalAlpha = 1 - fade / 100;
  ctx.imageSmoothingQuality = "high";
  // obrázek má počátek vlevo nahoře: roh = konec výšky, osa Y dolů
  ctx.transform((b[0] - a[0]) / i.naturalWidth, (b[1] - a[1]) / i.naturalWidth, (a[0] - c[0]) / i.naturalHeight, (a[1] - c[1]) / i.naturalHeight, c[0], c[1]);
  ctx.drawImage(i, 0, 0);
  ctx.restore();
}

/** výkres bez obrázků pro formáty, které je neunesou */
export function withoutImages(m: DraftModel): { model: DraftModel; n: number } {
  const n = m.entities.reduce((s, e) => s + (e.type === "image" ? 1 : 0), 0);
  return n ? { model: { ...m, entities: m.entities.filter((e) => e.type !== "image") }, n } : { model: m, n };
}
