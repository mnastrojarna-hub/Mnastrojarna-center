/**
 * Text v logu razítka (vlna 24 kolo 4, OPP2-12): logo je znak firmy, ne kanál poznámek. Obrázek s řádky textu (rastr:
 * pruhy inkoustu s mnoha znaky pod sebou) a SVG s prvky <text> se hodnotí jako volný text – audit poznámek (R1/R4) ho
 * u loga agenta nepustí (✗ drawing.note-style), u člověka je to ℹ. Bez OCR: rastr se posuzuje podle tvaru (řádky písma).
 */
import type { LogoTrace, TitleLogo } from "./title-block";
import { noteBug } from "./w28hlaseni/quiet";

/** nejvýš tolik řádků písma v logu (název firmy + heslo); víc = blok textu */
export const LOGO_TEXT_LINES_MAX = 3;

/** řádky textu SVG loga (<text>, <tspan> s vlastní polohou) – prázdné / bez textu = [] */
export function svgLogoTexts(svg: string): string[] {
  const out: string[] = [];
  const clean = (s: string) =>
    s
      .replace(/<[^>]+>/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  for (const m of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)) {
    const inner = m[1];
    // tspan s vlastní polohou (x / y / dy) = další řádek
    const spans = [...inner.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/gi)].filter((t) => /\b(?:y|dy)\s*=/.test(t[1]));
    if (spans.length > 1) for (const t of spans) {
      const v = clean(t[2]);
      if (v) out.push(v);
    }
    else {
      const v = clean(inner);
      if (v) out.push(v);
    }
  }
  return out;
}

/**
 * Řádky písma v rastru loga podle obrysu (`trace`, mřížka nejvýš 160 × 80): pruh = souvislé řádky mřížky s inkoustem; řádek
 * písma = nízký pruh (nejvýš pětina výšky) s nejméně 4 samostatnými úseky inkoustu v některém řádku (slova a znaky).
 */
export function rasterTextLines(t: LogoTrace | undefined): number {
  if (!t || !t.rects.length || t.rows < 8) return 0;
  const runs = new Array<number>(t.rows).fill(0);
  const ink = new Array<number>(t.rows).fill(0);
  for (let i = 0; i + 3 < t.rects.length; i += 4)
    for (let y = t.rects[i + 1]; y < t.rects[i + 3]; y++) {
      runs[y]++;
      ink[y] += t.rects[i + 2] - t.rects[i];
    }
  const minInk = Math.max(1, t.cols * 0.02);
  let lines = 0;
  let y = 0;
  while (y < t.rows) {
    if (ink[y] < minInk) {
      y++;
      continue;
    }
    const y0 = y;
    let maxRuns = 0;
    while (y < t.rows && ink[y] >= minInk) maxRuns = Math.max(maxRuns, runs[y++]);
    if (y - y0 <= Math.max(2, t.rows / 5) && maxRuns >= 4) lines++;
  }
  return lines;
}

const svgOf = (logo: TitleLogo): string | null => {
  const src = logo.svg ?? (/^data:image\/svg\+xml/i.test(logo.src) ? logo.src : null);
  if (!src) return null;
  const comma = src.indexOf(",");
  if (comma < 0) return null;
  const head = src.slice(0, comma);
  const body = src.slice(comma + 1);
  try {
    if (/;base64/i.test(head)) {
      const bin = typeof atob === "function" ? atob(body) : Buffer.from(body, "base64").toString("binary");
      return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    }
    return decodeURIComponent(body);
  } catch (bug0) {
    noteBug(bug0, "logo-text.svgOf");
    return null;
  }
};

/** text loga: řádky SVG textu (čitelné) a počet řádků písma v rastru (tvar) */
export function logoText(logo: TitleLogo | undefined): { texts: string[]; lines: number } {
  if (!logo?.src) return { texts: [], lines: 0 };
  const svg = svgOf(logo);
  const texts = svg ? svgLogoTexts(svg) : [];
  return { texts, lines: Math.max(texts.length, rasterTextLines(logo.trace)) };
}
