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
export type SheetQr = { url: string; kind?: "doc" | "file" };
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
  const cands: Vec2[] = [
    [t.x - 5 - s, t.y + t.h - h - 2], // vlevo od razítka, nad spodním rámem
    [t.x + t.w - s, Math.min(t.y, ...o.busy.filter((b) => b.x + b.w > t.x && b.x < t.x + t.w && b.y < t.y).map((b) => b.y)) - 3 - h], // nad razítkem a tabulkami
    [f.x + 4, f.y + 3], // levý horní roh
    [f.x + f.w - 4 - s, f.y + 3], // pravý horní roh
  ];
  const at = cands.find(([x, y]) => {
    const r = { x, y, w: s, h };
    return x >= f.x && y >= f.y && x + s <= f.x + f.w && y + h <= f.y + f.h && !o.busy.some((b) => hit(r, b));
  });
  if (!at) return { err: tr("na listu není volné místo {0} × {0} mm pro QR kód mimo pohledy a tabulky – zvolte větší list nebo menší měřítko", Math.ceil(s)) };
  polys.push(...qrRects(q, at[0], at[1], m));
  const cx = at[0] + s / 2;
  texts.push({ x: cx, y: at[1] + s + 2.6, s: o.pending ? tr("QR · K POTVRZENÍ") : qr.kind === "file" ? tr("QR · výkres PDF") : tr("QR · sdílený výkres"), size: 2.5, anchor: "middle", layer: "text" });
  return { rect: { x: at[0], y: at[1], w: s, h }, version: q.version, modules: q.size, mm: Math.round(s * 10) / 10 };
}

/**
 * `výkres qr …` na údajích listu: nový `meta` listu a řádek protokolu. `last` = poslední odkaz běhu (`sdílet`,
 * `… export pdf odkaz`); bez něj a bez zadané adresy chyba s návodem. Odkaz delší, než QR unese, je chyba hned (nic tichého).
 */
export function qrMetaCmd(cmd: { url?: string; off?: true }, meta: Record<string, unknown>, last: { url: string; kind: "doc" | "file" } | null): { meta: Record<string, unknown>; line: string } {
  if (cmd.off) {
    if (!meta.qr) throw new Error(tr("výkres qr smazat: list QR kód nemá"));
    const { qr: _old, ...rest } = meta;
    void _old;
    return { meta: rest, line: tr("✓ QR kód odkazu z listu odebrán") };
  }
  const url = cmd.url ?? last?.url;
  if (!url) throw new Error(tr("výkres qr: zatím žádný odkaz – nejdřív „sdílet výkres úložiště“ (krátký odkaz) nebo „výkres export pdf odkaz“, případně výkres qr odkaz \"https://…\""));
  let q: QrCode;
  try {
    q = encodeQr(url, "M");
  } catch {
    throw new Error(tr("výkres qr: odkaz má {0} znaků – do QR kódu se nevejde (nejvýš 2 331); použijte krátký odkaz „sdílet výkres úložiště“", url.length));
  }
  const kind: "doc" | "file" = cmd.url ? (/[#&]f=/.test(url) ? "file" : "doc") : last!.kind;
  const qr: SheetQr = { url, kind };
  return { meta: { ...meta, qr }, line: tr("✓ QR kód odkazu na listu: verze {0}, {1}×{1} modulů, úroveň M ({2}) – {3}", q.version, q.size, kind === "file" ? tr("PDF výkresu") : tr("sdílený výkres"), url) };
}
