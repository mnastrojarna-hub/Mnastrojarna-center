/**
 * Nativní QR kód na listu výkresu (vlna 25 a15b, A09 / A21): `výkres qr` vloží QR kód odkazu (sdílený výkres nebo přímý
 * odkaz na PDF) na list jako VEKTOR – plné čtverečky modulů (vrstva kót, černě) v souřadnicích listu, takže ho SVG, PDF,
 * DXF i tisk nesou stejně jako ostatní geometrii listu. Kodér je vlastní (cad/qr.ts, úroveň M), žádný externí generátor.
 *
 * Umístění: volné místo vpravo dole u razítka (vlevo od něj, pak nad tabulkami, pak levý horní roh rámu) mimo pohledy a
 * tabulky; tichá zóna 4 moduly. Pod kódem popisek – u listu s kótami k potvrzení (R23) „K POTVRZENÍ“, aby stav viděl i ten,
 * kdo list jen naskenuje (A21).
 */
import { encodeQr, type QrCode } from "./qr";
import { tr } from "./i18n";
import type { Vec2 } from "./types";

/** QR kód listu (uložen v údajích listu `meta.qr`) */
export type SheetQr = { url: string; kind?: "doc" | "file"; /** roh listu (vlna 25 kolo 4, `výkres qr vpravo dole`); bez něj volné místo u razítka */ pos?: QrPos; /** vlna 25 kolo 8 (jobfix): co sdílený dokument ukazuje – model / výkres (popisek podle obsahu odkazu) */ view?: "model" | "drawing" };

/**
 * Popisek pod QR (vlna 25 kolo 8, jobfix – zkouška cizího agenta T03: „QR · sdílený výkres“, i když se sdílel model):
 * podle toho, co odkaz skutečně obsahuje – PDF výkresu, sdílený model, sdílený výkres; adresa zadaná ručně bez známého obsahu
 * = „sdílený odkaz“ (nic nedomýšlí). R23 (kóty k potvrzení) má přednost.
 */
export function qrCaption(qr: Pick<SheetQr, "kind" | "view">, pending: boolean): string {
  if (pending) return tr("QR · K POTVRZENÍ");
  if (qr.kind === "file") return tr("QR · výkres PDF");
  if (qr.view === "model") return tr("QR · sdílený model");
  if (qr.view === "drawing") return tr("QR · sdílený výkres");
  return tr("QR · sdílený odkaz");
}
const qrWhat = (kind: "doc" | "file", view: SheetQr["view"]): string => (kind === "file" ? tr("PDF výkresu") : view === "model" ? tr("sdílený model") : view === "drawing" ? tr("sdílený výkres") : tr("sdílený odkaz"));
export type QrPos = "bottom-right" | "bottom-left" | "top-right" | "top-left";
/** název rohu pro protokol */
export const qrPosText = (p: QrPos): string => ({ "bottom-right": tr("vpravo dole"), "bottom-left": tr("vlevo dole"), "top-right": tr("vpravo nahoře"), "top-left": tr("vlevo nahoře") })[p];
type Rect = { x: number; y: number; w: number; h: number };
type PolyLike = { pts: Vec2[]; layer: "dim"; fill: true };
type TextLike = { x: number; y: number; s: string; size: number; anchor: "start" | "middle" | "end"; layer: "text" };

/** velikost modulu [mm]: kód ~ 26 mm, ale modul nejméně 0,5 mm (čitelnost tisku) a nejvýš 1 mm */
export const qrModuleMm = (q: Pick<QrCode, "size">) => Math.min(1, Math.max(0.5, 26 / (q.size + 8)));

/** plné obdélníky modulů (sloučené vodorovné běhy) – levý horní roh tiché zóny v `x`, `y` (mm listu, y dolů) */
export function qrRects(q: QrCode, x: number, y: number, m: number): PolyLike[] {
  const out: PolyLike[] = [];
  for (let r = 0; r < q.size; r++) {
    for (let c = 0; c < q.size; ) {
      if (!q.modules[r][c]) {
        c++;
        continue;
      }
      let e = c;
      while (e < q.size && q.modules[r][e]) e++;
      const x0 = x + (4 + c) * m;
      const x1 = x + (4 + e) * m;
      const y0 = y + (4 + r) * m;
      const y1 = y0 + m;
      out.push({ layer: "dim", fill: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] });
      c = e;
    }
  }
  return out;
}

const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * QR kód na list: poly + popisek do `polys` / `texts`. `busy` = pohledy a tabulky (mm listu), `title` = obdélník razítka,
 * `frame` = vnitřek rámu. Vrací obdélník kódu, nebo `{ err }` (odkaz se do QR nevejde / na listu není volné místo).
 */
export function placeSheetQr(
  qr: SheetQr,
  o: { title: Rect; frame: Rect; busy: readonly Rect[]; pending: boolean },
  polys: PolyLike[],
  texts: TextLike[],
): { rect: Rect; version: number; modules: number; mm: number } | { err: string } {
  let q: QrCode;
  try {
    q = encodeQr(qr.url, "M");
  } catch {
    return { err: tr("odkaz má {0} znaků – do QR kódu se nevejde (nejvýš 2 331); použijte krátký odkaz (sdílet výkres úložiště)", qr.url.length) };
  }
  const m = qrModuleMm(q);
  const s = (q.size + 8) * m;
  const capH = 7.5;
  const h = s + capH;
  const { title: t, frame: f } = o;
  // roh listu (vlna 25 kolo 4): pravý dolní roh zabírá razítko – QR jde nad razítko a tabulky k pravému okraji
  // vpravo dole: hned nad razítkem u pravého okraje, je-li tam tabulka / pohled, tak těsně nad ní (nejnižší volné místo)
  // (popisek pod kódem je širší než kód – od rámu 4 mm jako ostatní rohy)
  const rx = Math.min(t.x + t.w, f.x + f.w) - 4 - s;
  const aboveTitle: Vec2[] = [t.y, ...o.busy.filter((b) => b.x + b.w > rx && b.x < t.x + t.w && b.y < t.y).map((b) => b.y).sort((a, b) => b - a)].map((y) => [rx, y - 3 - h] as Vec2);
  const corner: Record<QrPos, Vec2[]> = {
    "bottom-right": aboveTitle,
    "bottom-left": [[f.x + 4, f.y + f.h - h - 3]],
    "top-left": [[f.x + 4, f.y + 3]],
    "top-right": [[f.x + f.w - 4 - s, f.y + 3]],
  };
  const cands: Vec2[] = qr.pos
    ? corner[qr.pos]
    : [
        [t.x - 5 - s, t.y + t.h - h - 2], // vlevo od razítka, nad spodním rámem
        ...corner["bottom-right"], // nad razítkem a tabulkami
        ...corner["top-left"], // levý horní roh
        ...corner["top-right"], // pravý horní roh
      ];
  const at = cands.find(([x, y]) => {
    const r = { x, y, w: s, h };
    return x >= f.x && y >= f.y && x + s <= f.x + f.w && y + h <= f.y + f.h && !o.busy.some((b) => hit(r, b));
  });
  // zvolený roh obsazený = chyba s radou, nikdy tiše jinam
  if (!at && qr.pos) return { err: tr("v rohu listu {0} není volné místo {1} × {1} mm pro QR kód (pohled, tabulka nebo razítko) – zvolte jiný roh (výkres qr vlevo dole …), větší list nebo menší měřítko", qrPosText(qr.pos), Math.ceil(s)) };
  if (!at) return { err: tr("na listu není volné místo {0} × {0} mm pro QR kód mimo pohledy a tabulky – zvolte větší list nebo menší měřítko", Math.ceil(s)) };
  polys.push(...qrRects(q, at[0], at[1], m));
  const cx = at[0] + s / 2;
  texts.push({ x: cx, y: at[1] + s + 2.6, s: qrCaption(qr, o.pending), size: 2.5, anchor: "middle", layer: "text" });
  return { rect: { x: at[0], y: at[1], w: s, h }, version: q.version, modules: q.size, mm: Math.round(s * 10) / 10 };
}

/**
 * `výkres qr …` na údajích listu: nový `meta` listu a řádek protokolu. `last` = poslední odkaz běhu (`sdílet`,
 * `… export pdf odkaz`); bez něj a bez zadané adresy chyba s návodem. Odkaz delší, než QR unese, je chyba hned (nic tichého).
 */
export function qrMetaCmd(cmd: { url?: string; off?: true; pos?: QrPos | "auto" }, meta: Record<string, unknown>, last: { url: string; kind: "doc" | "file"; view?: "model" | "drawing" } | null): { meta: Record<string, unknown>; line: string } {
  if (cmd.off) {
    if (!meta.qr) throw new Error(tr("výkres qr smazat: list QR kód nemá"));
    const { qr: _old, ...rest } = meta;
    void _old;
    return { meta: rest, line: tr("✓ QR kód odkazu z listu odebrán") };
  }
  // jen poloha (výkres qr vpravo dole) u listu, který QR už má: adresa zůstane
  const had = meta.qr as SheetQr | undefined;
  const keep = !cmd.url && cmd.pos && had?.url ? had : null;
  const url = cmd.url ?? (keep ? keep.url : last?.url);
  if (!url) throw new Error(tr("výkres qr: zatím žádný odkaz – nejdřív „sdílet výkres úložiště“ (krátký odkaz) nebo „výkres export pdf odkaz“, případně výkres qr odkaz \"https://…\""));
  let q: QrCode;
  try {
    q = encodeQr(url, "M");
  } catch {
    throw new Error(tr("výkres qr: odkaz má {0} znaků – do QR kódu se nevejde (nejvýš 2 331); použijte krátký odkaz „sdílet výkres úložiště“", url.length));
  }
  const kind: "doc" | "file" = cmd.url ? (/[#&]f=/.test(url) ? "file" : "doc") : keep ? (keep.kind ?? "doc") : last!.kind;
  // poloha: zadaná, jinak dosavadní (auto ji zruší)
  const pos = cmd.pos === "auto" ? undefined : (cmd.pos ?? had?.pos);
  // pohled sdíleného dokumentu: z posledního odkazu běhu (i když je adresa zadaná ručně a shoduje se), jinak neznámý
  const view = kind === "file" ? undefined : cmd.url ? (last && last.url === url ? last.view : undefined) : keep ? keep.view : last!.view;
  const qr: SheetQr = { url, kind, ...(pos ? { pos } : {}), ...(view ? { view } : {}) };
  const where = pos ? tr(" · roh listu {0}", qrPosText(pos)) : "";
  return { meta: { ...meta, qr }, line: tr("✓ QR kód odkazu na listu: verze {0}, {1}×{1} modulů, úroveň M ({2}) – {3}", q.version, q.size, qrWhat(kind, view), url) + where };
}
