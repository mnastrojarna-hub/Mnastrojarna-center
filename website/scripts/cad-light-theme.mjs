#!/usr/bin/env node
/**
 * UI26-04: světlý motiv CADu podle logomanuálu. Panely, dialogy a strom jsou psané třídami s pevnými barvami (text-[#6b7785],
 * bg-[#eef2f6], text-ink-700/50 …). Místo přepisu stovek míst z nich tenhle skript odvodí jednu paletu: modrošedé plochy, čáry
 * a texty → neutrální stupnice od antracitu #272425 k bílé, slabé texty → kontrast aspoň 4,5 : 1 (WCAG AA), plná barevná tlačítka
 * s bílým textem → bílá čitelná na AA. Výsledek je statické CSS (žádná práce za běhu); tmavý motiv odvozuje src/cad/w25gui216.
 *   node scripts/cad-light-theme.mjs [--check]      → src/app/cad-light.css (spouští i prebuild)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tw from "tailwindcss/colors.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = path.join(ROOT, "src/app/cad-light.css");

/** stupnice světlého motivu (antracit → bílá) */
export const LIGHT = { text: "#272425", text2: "#4a4748", muted: "#5f5d5e", line: "#d3cfd0", lineSoft: "#e7e4e5", lineStrong: "#8f8b8c", tint: "#fbfafa", well: "#f6f5f5", well2: "#eeecec", hover: "#e4e1e2", press: "#d5d1d2" };
/** nejtmavší běžná světlá plocha, na které musí být text čitelný */
export const WORST = LIGHT.hover;
export const AA = 4.5;

const OWN = {
  brand: { DEFAULT: "#E03930", 600: "#C92E26", 400: "#F0574F", glow: "#FF4A3D" },
  ink: { DEFAULT: "#0F0E0E", 900: "#141213", 800: "#1B1919", 700: "#272425" },
  steel: { DEFAULT: "#6C6D6F", 100: "#F3F3F2", 200: "#E6E6E4", 300: "#C9CACB", 400: "#9A9B9D", 500: "#6C6D6F" },
};
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
export const over = (c, bg, a) => c.map((x, i) => x * a + bg[i] * (1 - a));
/** ztmaví barvu téhož odstínu, až splní podmínku */
const darken = (c, ok) => {
  let k = 1;
  let out = c;
  while (!ok(out.map(Math.round)) && k > 0) out = c.map((x) => x * (k -= 0.01));
  return out.map(Math.round);
};

/** barva a krytí z třídy (`[#6b7785]`, `ink-700/55`, `amber-700`), null = není pevná barva */
export function parse(token) {
  const m = /^(.+?)(?:\/(\d+|\[[\d.]+\]))?$/.exec(token);
  if (!m) return null;
  const a = m[2] ? (m[2][0] === "[" ? +m[2].slice(1, -1) : +m[2] / 100) : 1;
  const h = /^\[(#[0-9a-fA-F]{6})\]$/.exec(m[1])?.[1];
  if (h) return { c: rgb(h), a };
  const [name, shade = "DEFAULT"] = m[1].split("-");
  const v = OWN[name] ? OWN[name][shade] : shade !== "DEFAULT" && typeof tw[name] === "object" ? tw[name][shade] : null;
  return v ? { c: rgb(v), a } : null;
}
/** modrošedá (ne pastelová modrá štítku): malý rozdíl složek a převaha modré */
const coolGrey = ([r, g, b]) => {
  const d = Math.max(r, g, b) - Math.min(r, g, b);
  return b >= g && g >= r && d > 0 && (lum([r, g, b]) > 0.5 ? d <= 16 && !(b >= 251 && d >= 10) : d <= 42);
};

/** deklarace světlého motivu pro vlastnost a barvu, null = beze změny */
export function lightDecl(prop, { c, a }) {
  const Y = lum(c);
  if (prop === "text" || prop === "placeholder") {
    if (Y > 0.36) return coolGrey(c) || Math.max(...c) - Math.min(...c) < 6 ? (Y < 0.5 ? `color:${LIGHT.muted}` : null) : null; // světlý text patří tmavým plochám
    if (coolGrey(c) && a === 1) return `color:${Y <= 0.045 ? LIGHT.text : Y <= 0.13 ? LIGHT.text2 : LIGHT.muted}`;
    const bg = rgb(a < 1 ? LIGHT.well : WORST);
    if (a < 1) {
      for (let k = Math.round(a * 100); k <= 100; k++) if (contrast(over(c, bg, k / 100), bg) >= AA + 0.05) return k / 100 === a ? null : `color:rgb(${c.join(" ")} / ${k / 100})`;
      return `color:${hex(darken(c, (x) => contrast(x, bg) >= AA + 0.05))}`;
    }
    return contrast(c, bg) >= AA ? null : `color:${hex(darken(c, (x) => contrast(x, bg) >= AA + 0.05))}`;
  }
  const grey = coolGrey(c);
  if (prop === "bg") {
    if (grey && Y > 0.5) return `background-color:${Y >= 0.965 ? LIGHT.tint : Y >= 0.9 ? LIGHT.well : Y >= 0.835 ? LIGHT.well2 : Y >= 0.72 ? LIGHT.hover : LIGHT.press}`;
    if (grey && Y < 0.05 && a === 1) return `background-color:${LIGHT.text}`;
    const W = [255, 255, 255];
    if (!grey && a >= 0.9 && Y > 0.1 && Y < 0.4 && Math.max(...c) - Math.min(...c) > 90 && contrast(c, W) < AA) return `background-color:${hex(darken(c, (x) => contrast(x, W) >= AA + 0.05))}`;
    return null;
  }
  if (prop === "border" || prop === "divide") return grey && a === 1 && Y > 0.2 ? `border-color:${Y >= 0.76 ? LIGHT.lineSoft : Y >= 0.45 ? LIGHT.line : LIGHT.lineStrong}` : null;
  return null;
}

const CLASS = /(?:^|[\s"'`{(])((?:[a-z-]+:)*(?:bg|text|border(?:-[trblxy])?|divide(?:-[xy])?|placeholder)-(?:\[#[0-9a-fA-F]{6}\]|[a-z]+(?:-\d+|-glow)?)(?:\/(?:\[[\d.]+\]|\d+))?)(?=$|[\s"'`})])/g;
const PSEUDO = { hover: ":hover", focus: ":focus", "focus-visible": ":focus-visible", "focus-within": ":focus-within", active: ":active", disabled: ":disabled", last: ":last-child" };
const MEDIA = { sm: "(min-width:640px)", md: "(min-width:768px)", lg: "(min-width:1024px)", "max-sm": "not all and (min-width:640px)", "max-lg": "not all and (min-width:1024px)" };
const SIDE = { t: "top", r: "right", b: "bottom", l: "left" };
/** kde pravidla neplatí: papír výkresu, tmavá lišta, tmavé ostrovy (konzole) */
const SCOPE = ':where(html[data-mncad-theme="light"]) ';
const NOT = ":where(:not([data-sheet] *,.cad-icons-dark,.cad-icons-dark *,[data-mncad-dark],[data-mncad-dark] *))";
const esc = (s) => s.replace(/([^a-zA-Z0-9_-])/g, "\\$1");

/** celé pravidlo třídy; stejná váha jako původní třída (`:where`), takže `hover:` a podmíněné třídy dál vyhrávají */
export function lightRule(cls) {
  const m = /^((?:[a-z-]+:)*)(bg|text|border(?:-[trblxy])?|divide(?:-[xy])?|placeholder)-(.+)$/.exec(cls);
  const col = m && parse(m[3]);
  if (!col) return null;
  const variants = m[1] ? m[1].slice(0, -1).split(":") : [];
  const ph = m[2] === "placeholder" || variants.includes("placeholder");
  let d = lightDecl(ph ? "placeholder" : m[2].split("-")[0], col);
  if (!d) return null;
  const side = /^border-([trblxy])$/.exec(m[2])?.[1];
  if (side) d = (side === "x" ? "lr" : side === "y" ? "tb" : side).split("").map((s) => d.replace("border-", `border-${SIDE[s]}-`)).join(";");
  let sel = `.${esc(cls)}`;
  let pre = "";
  let media = "";
  for (const v of variants) {
    if (PSEUDO[v]) sel += PSEUDO[v];
    else if (v === "group-hover") pre = ".group:hover ";
    else if (MEDIA[v]) media = MEDIA[v];
    else if (v !== "placeholder") return null;
  }
  const rule = `${SCOPE}${pre}${sel}${NOT}${ph ? "::placeholder" : ""}${m[2].startsWith("divide") ? ">:not([hidden])~:not([hidden])" : ""}{${d}}`;
  return media ? `@media ${media}{${rule}}` : rule;
}

function files(p) {
  return fs.statSync(p).isFile() ? (/\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p) ? [p] : []) : fs.readdirSync(p).sort().flatMap((n) => files(path.join(p, n)));
}
/** barevné třídy, které CAD používá */
export function usedClasses() {
  const used = new Set();
  for (const r of ["src/components/cad", "src/cad"]) for (const f of files(path.join(ROOT, r))) if (!/i18n|content|light-theme/.test(f)) for (const m of fs.readFileSync(f, "utf8").matchAll(CLASS)) used.add(m[1]);
  return [...used].sort();
}
export function lightCss() {
  const rules = usedClasses().map(lightRule).filter(Boolean);
  // základní třídy před variantami (hover, šířka okna) – při stejné váze rozhoduje pořadí
  const rank = (r) => (r.startsWith("@media") ? 2 : /:(hover|focus|active|disabled)/.test(r) ? 1 : 0);
  rules.sort((a, b) => rank(a) - rank(b));
  return `/* UI26-04: vytváří scripts/cad-light-theme.mjs – neupravovat ručně */\n${rules.join("\n")}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const css = lightCss();
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (process.argv.includes("--check")) process.exit(css === old ? 0 : 1);
  if (css !== old) fs.writeFileSync(OUT, css);
  console.log(`[cad-light-theme] ${css.split("\n").length - 2} pravidel, ${css.length} B${css === old ? " (beze změny)" : ""}`);
}
