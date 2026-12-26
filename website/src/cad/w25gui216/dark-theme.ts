/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-05): tmavý režim CADu.
 *
 * CAD (panely, pás karet, dialogy, nabídky) je napsaný utilitními třídami Tailwindu se světlými barvami (bg-white,
 * text-[#4a5664], border-[#cfd6de] …) – stovky míst. Místo přepisování každé komponenty se tmavé téma odvozuje z tříd
 * samotných: pro každou barevnou třídu, která se v dokumentu objeví, vznikne tmavé pravidlo (`darkRuleFor`) platné jen pod
 * `html[data-mncad-theme="dark"]`. Pravidla jsou čistá funkce třídy (testovatelná bez prohlížeče):
 *
 *  * světlá pozadí → antracitové plochy (korporátní antracit #272425 dle logomanuálu, odstíny S0–S3); pastelové štítky
 *    (žlutá, červená, zelená, modrá) → tmavé tónované plochy téhož odstínu; průsvitné tmavé překryvy → průsvitná bílá;
 *  * tmavé a středně tmavé texty → světlé téhož odstínu, zesvětlené tak, aby kontrast proti NEJSVĚTLEJŠÍ tmavé ploše (S3)
 *    byl aspoň 4,5 : 1 (WCAG 2.1 AA pro běžný text) – korporátní červená textu se tak zesvětlí (#E03930 má na tmavé ploše
 *    jen ~3,6 : 1), plochy a ikony v korporátní červené zůstávají;
 *  * plná barevná tlačítka s bílým textem (korporátní červená, zelená OK) se ztmaví na kontrast bílé ≥ 4,5 : 1;
 *  * světlé okraje → tmavé okraje; tmavé průsvitné okraje (ink/10) → průsvitná bílá.
 *
 * Výkres zůstává na bílém papíře: pravidla neplatí uvnitř `[data-sheet]` (list výkresu) ani `[data-mncad-light]`.
 * 3D pohled má vlastní pozadí (Zobrazení → Pozadí). Přepínač: Nastavení → Zobrazení → Motiv (podle systému / světlý / tmavý).
 */
import twColors from "tailwindcss/colors";

export type CadTheme = "system" | "light" | "dark";
export const CAD_THEMES: readonly CadTheme[] = ["system", "light", "dark"];

/** výsledný motiv: volba uživatele, u „podle systému“ prefers-color-scheme */
export function resolveTheme(pref: CadTheme | undefined, systemDark: boolean): "light" | "dark" {
  return pref === "dark" || (pref !== "light" && systemDark) ? "dark" : "light";
}

// ---------- barvy ----------
export type RGB = [number, number, number];
type RGBA = [number, number, number, number];

/** tmavé plochy (antracit): S0 pozadí aplikace, S1 panel, S2 zvýrazněná plocha, S3 nejsvětlejší (najetí myší, karty) */
export const SURF = { s0: "#191718", s1: "#211f20", s2: "#292728", s3: "#323031" } as const;
export const FG = "#ECEAEB";
const BORDER_LIGHT = "#363334";
const BORDER = "#474345";
/** minimální kontrast textu (WCAG 2.1 AA, běžný text) */
export const AA = 4.5;
/** nejsvětlejší tmavá plocha, na které leží průsvitný bílý text (aktivní záložka, karta na pásu) */
const CHROME: RGB = [68, 67, 68];

const BRAND: Record<string, string> = { DEFAULT: "#E03930", "600": "#C92E26", "400": "#F0574F", glow: "#FF4A3D", "700": "#B3261E" };
const INK: Record<string, string> = { DEFAULT: "#0F0E0E", "900": "#141213", "800": "#1B1919", "700": "#272425", "600": "#363233" };
const STEEL: Record<string, string> = { DEFAULT: "#6C6D6F", "50": "#F8F8F7", "100": "#F3F3F2", "200": "#E6E6E4", "300": "#C9CACB", "400": "#9A9B9D", "500": "#6C6D6F" };

export function hexRgb(h: string): RGBA | null {
  const m = /^#?([0-9a-f]{3,8})$/i.exec(h.trim());
  if (!m) return null;
  let s = m[1];
  if (s.length === 3 || s.length === 4) s = [...s].map((c) => c + c).join("");
  if (s.length !== 6 && s.length !== 8) return null;
  const n = (i: number) => parseInt(s.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), s.length === 8 ? n(6) / 255 : 1];
}
const toHex = (c: RGB) => "#" + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
const css = (c: RGB, a = 1) => (a >= 0.999 ? toHex(c) : `rgb(${c.map((x) => Math.round(x)).join(" ")} / ${+a.toFixed(3)})`);

const lin = (v: number) => {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
/** relativní jas (WCAG) */
export const luminance = (c: RGB) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
/** kontrastní poměr WCAG */
export function contrast(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] * t + b[0] * (1 - t), a[1] * t + b[1] * (1 - t), a[2] * t + b[2] * (1 - t)];

function rgbHsl([r, g, b]: RGB): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const mx = Math.max(R, G, B);
  const mn = Math.min(R, G, B);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}
function hslRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const S = (k: keyof typeof SURF) => hexRgb(SURF[k])!.slice(0, 3) as RGB;

/** barva třídy (`ink-700`, `amber-50`, `[#f3f6f9]`, `white`, `brand-600` …) a průhlednost (`/55`, `/[0.03]`) */
export function parseColor(token: string): RGBA | null {
  const m = /^(.+?)(?:\/(\d+|\[[\d.]+\]))?$/.exec(token);
  if (!m) return null;
  const [, col, op] = m;
  let a = 1;
  if (op) a = op.startsWith("[") ? parseFloat(op.slice(1, -1)) : parseInt(op, 10) / 100;
  let c: RGBA | null = null;
  const arb = /^\[(#[0-9a-fA-F]{3,8})\]$/.exec(col);
  const rgba = /^\[rgba?\(([\d.]+)[, _]+([\d.]+)[, _]+([\d.]+)(?:[, _/]+([\d.]+))?\)\]$/.exec(col);
  if (arb) c = hexRgb(arb[1]);
  else if (rgba) c = [+rgba[1], +rgba[2], +rgba[3], rgba[4] !== undefined ? +rgba[4] : 1];
  else if (col === "white") c = [255, 255, 255, 1];
  else if (col === "black") c = [0, 0, 0, 1];
  else {
    const n = /^([a-z]+)(?:-(\d+|DEFAULT|glow))?$/.exec(col);
    if (!n) return null;
    const [, name, shade = "DEFAULT"] = n;
    const own = name === "brand" ? BRAND : name === "ink" ? INK : name === "steel" ? STEEL : null;
    if (own) c = own[shade] ? hexRgb(own[shade]) : null;
    else {
      const pal = (twColors as unknown as Record<string, Record<string, string> | string>)[name];
      const v = typeof pal === "object" && pal && shade !== "DEFAULT" ? pal[shade] : undefined;
      c = v ? hexRgb(v) : null;
    }
  }
  if (!c) return null;
  return [c[0], c[1], c[2], c[3] * a];
}

/** zesvětlí barvu (stejný odstín) na kontrast ≥ `min` proti ploše `bg` */
const round = (c: RGB): RGB => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
export function liftTo(c: RGB, bg: RGB, min = AA): RGB {
  // cíl s malou rezervou a po zaokrouhlení na celé složky (zápis #rrggbb) – výsledek nesmí spadnout pod hranici
  const ok = (x: RGB) => contrast(round(x), bg) >= min + 0.02;
  if (ok(c)) return round(c);
  const [h, s] = rgbHsl(c);
  let l = rgbHsl(c)[2];
  let out = c;
  for (let i = 0; i < 100 && !ok(out); i++) {
    l = Math.min(1, l + 0.01);
    out = hslRgb(h, Math.min(s, 0.85), l);
  }
  return round(out);
}
/** ztmaví plnou barvu tlačítka tak, aby na ní měl bílý text kontrast ≥ AA */
export function darkenForWhite(c: RGB): RGB {
  const W: RGB = [255, 255, 255];
  if (contrast(c, W) >= AA) return c;
  const [h, s, l0] = rgbHsl(c);
  let l = l0;
  let out = c;
  for (let i = 0; i < 100 && contrast(round(out), W) < AA + 0.02; i++) {
    l = Math.max(0, l - 0.01);
    out = hslRgb(h, s, l);
  }
  return round(out);
}

/** tmavá plocha za světlé pozadí `c` (odstín zachován u pastelových štítků) */
/** modrošedá plocha rozhraní (#f3f6f9, #eef2f6, #dfe5eb …): sytost HSL má u světlých barev vysokou, ale barevný štítek to není – v tmavém motivu patří k antracitu (UI26-04) */
const coolGrey = ([r, g, b]: RGB) => b >= g && g >= r && b - r <= 16 && !(b >= 251 && b - r >= 10);
function darkSurface(c: RGB): RGB {
  const [h, s] = rgbHsl(c);
  const Y = luminance(c);
  if (s > 0.25 && Y < 0.985 && !coolGrey(c)) return hslRgb(h, Math.min(0.45, s * 0.5), 0.17);
  return Y >= 0.96 ? S("s1") : Y >= 0.88 ? S("s2") : Y >= 0.75 ? S("s3") : hexRgb("#3c393a")!.slice(0, 3) as RGB;
}
function darkBorder(c: RGB): RGB {
  const [h, s] = rgbHsl(c);
  if (s > 0.3) return hslRgb(h, 0.38, 0.32);
  return (hexRgb(luminance(c) > 0.85 ? BORDER_LIGHT : BORDER)!.slice(0, 3) as RGB);
}
/** světlý text za tmavý text `c` (průhlednost se promítne na plochu S1), kontrast ≥ AA i na nejsvětlejší ploše S3 */
function lightText(c: RGB, a: number): RGB {
  const [, s] = rgbHsl(c);
  // barevný text (červená, jantarová, zelená, modrá, korporátní červená): jen tolik zesvětlit, kolik AA vyžaduje
  if (s >= 0.4) return liftTo(a < 1 ? mix(c, S("s1"), Math.max(a, 0.35)) : c, S("s3"));
  // šedé a antracitové texty: světlá šeď, průhlednost (text-ink-700/55) zachová pořadí důležitosti
  const base = hexRgb(FG)!.slice(0, 3) as RGB;
  const solid = a < 1 ? mix(base, S("s1"), Math.max(a, 0.35)) : mix(base, S("s1"), 0.55 + 0.45 * (1 - luminance(c)));
  return liftTo(solid, S("s3"));
}

// ---------- třídy → pravidla ----------
type Prop = "bg" | "text" | "border" | "ring" | "divide" | "from" | "via" | "to" | "placeholder" | "outline";
const VARIANT_PSEUDO: Record<string, string> = { hover: ":hover", focus: ":focus", "focus-visible": ":focus-visible", "focus-within": ":focus-within", active: ":active", disabled: ":disabled", checked: ":checked", "aria-selected": '[aria-selected="true"]', first: ":first-child", last: ":last-child", odd: ":nth-child(odd)", even: ":nth-child(even)" };
const MEDIA: Record<string, string> = { sm: "(min-width: 640px)", md: "(min-width: 768px)", lg: "(min-width: 1024px)", xl: "(min-width: 1280px)", "max-sm": "not all and (min-width: 640px)", "max-md": "not all and (min-width: 768px)", "max-lg": "not all and (min-width: 1024px)" };
const ROOT = 'html[data-mncad-theme="dark"]';
/** kde téma neplatí: list výkresu (bílý papír) a výslovně světlé ostrovy */
const NOT_PAPER = ":not([data-sheet] *):not([data-mncad-light] *):not([data-mncad-light])";

/** CSS.escape pro názvy tříd Tailwindu (lomítko, hranaté závorky, #, dvojtečka, tečka, %) */
export const escClass = (c: string) => c.replace(/([^a-zA-Z0-9_-])/g, "\\$1").replace(/^(\d)/, "\\3$1 ");

/** deklarace tmavé varianty barvy (bez selektoru), nebo null = třída se v tmavém režimu nemění */
export function darkDecl(prop: Prop, rgba: RGBA): string | null {
  const c: RGB = [rgba[0], rgba[1], rgba[2]];
  const a = rgba[3];
  const Y = luminance(c);
  const [, sat] = rgbHsl(c);
  switch (prop) {
    case "bg":
    case "from":
    case "via":
    case "to": {
      let out: string | null = null;
      if (Y > 0.55) {
        if (a <= 0.3 && Y > 0.9) return null; // bílý závoj na tmavém prvku (bg-white/10) – beze změny
        out = css(darkSurface(c), a);
      } else if (Y < 0.08 && a <= 0.15) out = css([255, 255, 255], Math.min(0.14, a * 1.3)); // tmavý závoj najetí myší → světlý
      else if (a > 0.9 && sat > 0.35 && Y > 0.08 && Y < 0.5 && contrast(c, [255, 255, 255]) >= 2.6) {
        const d = darkenForWhite(c); // plné barevné tlačítko s bílým textem
        out = toHex(d) === toHex(c) ? null : css(d, a);
      }
      if (!out) return null;
      if (prop === "bg") return `background-color:${out}`;
      const z = out.startsWith("#") ? css(hexRgb(out)!.slice(0, 3) as RGB, 0) : out.replace(/\/ [\d.]+\)$/, "/ 0)");
      if (prop === "from") return `--tw-gradient-from:${out} var(--tw-gradient-from-position);--tw-gradient-to:${z} var(--tw-gradient-to-position);--tw-gradient-stops:var(--tw-gradient-from), var(--tw-gradient-to)`;
      if (prop === "via") return `--tw-gradient-to:${z} var(--tw-gradient-to-position);--tw-gradient-stops:var(--tw-gradient-from), ${out} var(--tw-gradient-via-position), var(--tw-gradient-to)`;
      return `--tw-gradient-to:${out} var(--tw-gradient-to-position)`;
    }
    case "text":
    case "placeholder": {
      if (contrast(c, S("s3")) >= AA && a >= 0.999) return null; // světlý / dost kontrastní text – beze změny
      if (Y > 0.6 && a < 1) {
        // průsvitná bílá na tmavém prvku (text-white/40): jen zvýšit krytí, aby i na nejsvětlejší tmavé ploše (záložka, karta) splnila AA
        for (let k = Math.round(a * 100); k <= 100; k++) if (contrast(mix(c, CHROME, k / 100), CHROME) >= AA + 0.02) return k / 100 <= a ? null : `color:${css(c, k / 100)}`;
        return `color:${css(c, 1)}`;
      }
      return `color:${css(lightText(c, a))}`;
    }
    case "border":
    case "divide":
    case "ring":
    case "outline": {
      let out: string | null = null;
      if (Y > 0.5) out = css(darkBorder(c), a);
      else if (Y < 0.1 && a < 0.5) out = css([255, 255, 255], Math.min(0.22, a * 1.1));
      if (!out) return null;
      if (prop === "border" || prop === "divide") return `border-color:${out}`;
      if (prop === "outline") return `outline-color:${out}`;
      return `--tw-ring-color:${out}`;
    }
  }
}

const CLASS_RE = /^((?:[a-z-]+:)*)(bg|text|border(?:-[trblxy])?|ring|divide(?:-[xy])?|from|via|to|placeholder|outline)-(.+)$/;

/** celé tmavé pravidlo pro třídu (selektor pod html[data-mncad-theme="dark"], mimo papír výkresu), nebo null */
export function darkRuleFor(cls: string): string | null {
  const m = CLASS_RE.exec(cls);
  if (!m) return null;
  const [, pre, rawProp, value] = m;
  const rgba = parseColor(value);
  if (!rgba) return null;
  const prop = (rawProp.startsWith("border") ? "border" : rawProp.startsWith("divide") ? "divide" : rawProp) as Prop;
  const decl = darkDecl(prop, rgba);
  if (!decl) return null;
  const variants = pre ? pre.slice(0, -1).split(":") : [];
  let pseudo = "";
  let group = "";
  let media: string | null = null;
  let placeholderEl = prop === "placeholder" ? "::placeholder" : "";
  for (const v of variants) {
    if (VARIANT_PSEUDO[v]) pseudo += VARIANT_PSEUDO[v];
    else if (v === "group-hover") group = ".group:hover ";
    else if (v === "placeholder") placeholderEl = "::placeholder";
    else if (MEDIA[v]) media = MEDIA[v];
    else return null; // neznámá varianta (data-[…], peer-…) – raději nic
  }
  const el = `.${escClass(cls)}`;
  const target = prop === "divide" ? `${el}${pseudo}${NOT_PAPER} > :not([hidden]) ~ :not([hidden])` : `${el}${pseudo}${NOT_PAPER}${placeholderEl}`;
  const rule = `${ROOT} ${group}${target}{${decl}}`;
  return media ? `@media ${media}{${rule}}` : rule;
}

/** základ tmavého motivu (pozadí stránky, výchozí barva textu, nativní ovládací prvky) */
export const DARK_BASE_CSS = `${ROOT}{color-scheme:dark}${ROOT} body{background-color:${SURF.s0};color:${FG}}${ROOT} ::selection{background:rgb(224 57 48 / .6);color:#fff}`;

/** všechna tmavá pravidla pro dané třídy (bez duplicit) */
export function darkCss(classes: Iterable<string>): string {
  const out: string[] = [];
  for (const c of new Set(classes)) {
    const r = darkRuleFor(c);
    if (r) out.push(r);
  }
  return out.join("\n");
}
