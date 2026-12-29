/**
 * Podložený obrázek (DD27-11): fotka nebo sken výkresu pod čarami k obkreslení. Uvnitř je vždy JPEG (prohlížeč jiný formát převede),
 * proto ho PDF vloží beze ztráty. Kreslí se pod vším, chytá se jen za okraj. DWG a DXF obrázek uvnitř souboru neumí – při uložení se
 * vynechá a program to řekne.
 */
import { tr } from "../../i18n";
import { kw, matchKw, registerCommand, type CmdCtx } from "../commands";
import { closestOnSeg, xfPt, xfVec, type Box } from "../geom";
import { registerKind } from "../kinds";
import type { DraftModel, NewEntity, Vec2 } from "../model";
import { spaceEntities, withSpaceEntities } from "../model";
import { setSelection } from "../session";
import { extents } from "../status";
import { B64, jpegBytes, jpegSize, type DImage } from "./image-core";
import { noteBug } from "../../w28hlaseni/quiet";

export const imageCorners = (e: Pick<DImage, "p" | "u" | "v">): Vec2[] => [e.p, [e.p[0] + e.u[0], e.p[1] + e.u[1]], [e.p[0] + e.u[0] + e.v[0], e.p[1] + e.u[1] + e.v[1]], [e.p[0] + e.v[0], e.p[1] + e.v[1]]];
const boxOfImg = (e: DImage): Box => {
  const c = imageCorners(e);
  return { x0: Math.min(...c.map((q) => q[0])), y0: Math.min(...c.map((q) => q[1])), x1: Math.max(...c.map((q) => q[0])), y1: Math.max(...c.map((q) => q[1])) };
};
const len = (a: Vec2) => Math.hypot(a[0], a[1]);
const num = (raw: string) => {
  const n = Number(raw.replace(",", "."));
  if (!Number.isFinite(n)) throw new Error(tr("„{0}“ není číslo", raw));
  return n;
};

registerKind<"image">({
  type: "image",
  label: () => tr("Obrázek"),
  curves: () => [],
  prims: (e) => [{ k: "img", p: e.p, u: e.u, v: e.v, src: e.src, fade: e.fade ?? 0 }],
  bbox: (e) => boxOfImg(e),
  snaps: (e) => imageCorners(e).map((p) => ({ kind: "end" as const, p })),
  grips: (e) => imageCorners(e),
  moveGrip: (e, i, p) => (i === 0 ? { ...e, p } : null),
  transform: (e, m) => ({ ...e, p: xfPt(m, e.p), u: xfVec(m, e.u), v: xfVec(m, e.v) }),
  info: (e, _c, F) => [[tr("Soubor"), e.name ?? "–"], [tr("Rozměr"), `${F.len(len(e.u))} × ${F.len(len(e.v))}`]],
  fields: (e) => [
    { key: "width", label: tr("Šířka"), value: len(e.u), kind: "num" },
    { key: "fade", label: tr("Zesvětlení v %"), value: e.fade ?? 0, kind: "int" },
  ],
  setField: (e, key, raw) => {
    const n = num(raw);
    if (key === "fade") return { ...e, fade: Math.max(0, Math.min(90, Math.round(n))) };
    if (key !== "width" || !(n > 0)) throw new Error(tr("neznámé pole „{0}“ – dostupná: {1}", key, "width, fade"));
    const k = n / len(e.u);
    return { ...e, u: [e.u[0] * k, e.u[1] * k], v: [e.v[0] * k, e.v[1] * k] };
  },
  hitDist: (e, p) => {
    const c = imageCorners(e);
    return Math.min(...c.map((a, i) => closestOnSeg(p, a, c[(i + 1) % 4]).d));
  },
});

/** nový obrázek přes šířku výkresu (prázdný výkres = šířka A4) s levým dolním rohem v rohu výkresu */
export function imageEntity(m: DraftModel, name: string, src: string, at?: Vec2, width?: number, fade = 40): NewEntity {
  const d = B64.test(src) ? src : `data:image/jpeg;base64,${src}`;
  let z: ReturnType<typeof jpegSize> = null;
  try {
    z = jpegSize(jpegBytes(d));
  } catch (bug0) {
    noteBug(bug0, "image.imageEntity");
    /* není base64 */
  }
  if (!z || !z.w || !z.h) throw new Error(tr("obrázek „{0}“ nejde přečíst – z textového příkazu jen JPEG v base64, tlačítkem i PNG a další", name));
  const ex = extents(m, m.entities);
  const w = width ?? (ex && ex.x1 - ex.x0 > 1e-9 ? ex.x1 - ex.x0 : 297);
  return { type: "image", p: at ?? (ex ? [ex.x0, ex.y0] : [0, 0]), u: [w, 0], v: [0, (w * z.h) / z.w], src: d, name, fade } as NewEntity;
}

/** soubor z počítače (JPG, PNG, WEBP…) → JPEG nejvýš 2400 bodů */
export async function fileToJpeg(f: Blob): Promise<string> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(bmp.width * k));
  cv.height = Math.max(1, Math.round(bmp.height * k));
  const g = cv.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  return cv.toDataURL("image/jpeg", 0.82);
}

export function attachImage(c: Pick<CmdCtx, "tx" | "session" | "log">, name: string, src: string, at?: Vec2, width?: number, fade?: number): string {
  const e = imageEntity(c.tx.model, name, src, at, width, fade) as Omit<DImage, "id" | "layer">;
  const id = c.tx.add(e as NewEntity);
  // pod všechno ostatní: v pořadí kreslení první
  c.tx.setModel((m) => {
    const l = spaceEntities(m, c.tx.space) ?? m.entities;
    return withSpaceEntities(m, c.tx.space, [...l.filter((x) => x.id === id), ...l.filter((x) => x.id !== id)]);
  });
  setSelection(c.session, [id]);
  c.log(tr("✓ obrázek „{0}“ podložen ({1}), šířka {2} mm – skutečnou velikost nastavte přes Opravit měřítko", name, id, +len(e.u).toFixed(2)));
  return id;
}

const KW = [kw("width", "šířka", "width", "breite"), kw("fade", "zesvětlit", "fade", "aufhellen")];
/** GUI: výběr souboru (nastavuje pracovní plocha) */
export const imageUi: { pick: (() => void) | null } = { pick: null };

registerCommand({
  id: "IMAGEATTACH",
  names: { cs: ["podložit-obrázek", "podložit-fotku"], en: ["imageattach", "underlay"], de: ["bild-unterlegen", "bild"] },
  alias: ["IAT"],
  group: "draw",
  desc: () => tr("podloží fotku nebo sken výkresu pod čáry; obkreslí se a velikost se nastaví přes Opravit měřítko"),
  usage: () => tr("podložit-obrázek (GUI) | podložit-obrázek \"foto.jpg\" <base64 JPEG> [0,0] [šířka 210] [zesvětlit 40]"),
  async: async (c, a) => {
    if (!a[1]) {
      if (c.interactive && imageUi.pick) return imageUi.pick();
      throw new Error(tr("podložit-obrázek: chybí obsah souboru (JPEG v base64)"));
    }
    let at: Vec2 | undefined, width: number | undefined, fade: number | undefined;
    for (let i = 2; i < a.length; i++) {
      const k = matchKw(a[i], KW)?.id;
      if (k === "width") width = num(a[++i] ?? "");
      else if (k === "fade") fade = Math.max(0, Math.min(90, num(a[++i] ?? "")));
      else {
        const p = /^(-?[\d.]+),(-?[\d.]+)$/.exec(a[i]);
        if (!p) throw new Error(tr("podložit-obrázek: neznámá volba {0}", a[i]));
        at = [Number(p[1]), Number(p[2])];
      }
    }
    if (width !== undefined && !(width > 0)) throw new Error(tr("šířka musí být větší než nula"));
    c.out("image", attachImage(c, a[0], a[1], at, width, fade));
  },
});

