/**
 * Tolerance kóty ve 2D výkresu (DD27-13): čtení a zápis stejné tolerance (`DimTol`), jakou má výkres z modelu (VM27-06).
 * V DWG a DXF ji nesou proměnné stylu DIMTOL / DIMLIM / DIMTP / DIMTM a uložení (H7) přípona DIMPOST; cizí programy ji
 * někdy píšou rovnou do textu kóty – přečte se taky a při změně se z textu odebere, aby na výkresu nebyla dvakrát.
 */
import { tr } from "../../i18n";
import { dimTolImplausible, fmtDimTol, parseDimTol, signText, type DimTol } from "../../w27znacky/tolerance";
import { dimGeom } from "../annot/kinds-annot";
import { keepDimText } from "../annot/dimgeom";
import { resolveDimStyle } from "../annot/dimstyle";
import type { DDimension } from "../annot/types";
import { checkDimText, parseDimText } from "../io/dimtext";
import { unitMm } from "../layout/util";
import type { DraftModel } from "../model";

export type Tol2d = {
  tol: DimTol | null;
  /** jmenovitý rozměr, jak ho kóta ukazuje (i s měřítkem DIMLFAC); úhel ve stupních */
  nominal: number;
  angular: boolean;
  /** tolerance je zapsaná v textu kóty, ne v jejích proměnných */
  inText: boolean;
};
type Ov = NonNullable<DDimension["overrides"]>;

const r9 = (n: number) => Math.round(n * 1e9) / 1e9 + 0;
const CODE = String.raw`(?<![A-Za-z\d])[A-Za-z]{1,2}\d{1,2}(?:\s*/\s*[A-Za-z]{1,2}\d{1,2})?(?![A-Za-z\d])`;
/** pole ISO 286 na začátku přípony („ H7“, „ H7/g6 mm“) */
const POST_FIT = new RegExp(`^\\s*(${CODE})`);
const afterValue = (post: string): [string, string] => {
  const i = post.indexOf("<>");
  return i < 0 ? ["", post] : [post.slice(0, i + 2), post.slice(i + 2)];
};
const fitIn = (post: string): string | null => {
  const m = POST_FIT.exec(afterValue(post)[1]);
  const t = m && parseDimTol(m[1]);
  return t?.kind === "fit" ? t.code : null;
};
const withFit = (post: string, code: string | null): string => {
  const [a, b0] = afterValue(post);
  const b = fitIn(post) ? b0.replace(POST_FIT, "") : b0;
  const s = `${a}${code ? ` ${code}` : ""}${b}`;
  return s === "<>" ? "" : s;
};

/** co kóta ukazuje: tolerance z proměnných (i ze stylu), z přípony, nebo z textu */
export function readDimTol(m: DraftModel, e: DDimension): Tol2d {
  const g = dimGeom(e, { model: m }).measured;
  const angular = e.kind === "angular" || e.kind === "angular3";
  const st = resolveDimStyle(m, e.style, e.overrides);
  const nominal = r9(Math.abs(g) * (angular ? 1 : Math.abs(st.dimlfac || 1)));
  const out = (tol: DimTol | null, inText = false): Tol2d => ({ tol, nominal, angular, inText });
  const text = e.text?.trim() ? e.text : "";
  if (text) {
    const i = parseDimText(text.replace(/<>/g, `${nominal}`));
    if (i.fit && parseDimTol(i.fit)) return out({ kind: "fit", code: i.fit }, true);
    if (i.tol) return out(symOr(i.tol.upper, i.tol.lower), true);
    // text bez „<>“ proměnné tolerance neukáže
    if (!text.includes("<>")) return out(null);
  }
  if (!angular) {
    const code = fitIn(st.dimpost ?? "");
    if (code) return out({ kind: "fit", code });
  }
  if (st.dimlim) return out({ kind: "limits", max: r9(nominal + st.dimtp), min: r9(nominal - st.dimtm) });
  if (st.dimtol && (st.dimtp || st.dimtm)) return out(symOr(r9(st.dimtp), r9(-st.dimtm)));
  return out(null);
}
const symOr = (upper: number, lower: number): DimTol => (upper > 0 && upper === -lower ? { kind: "sym", v: upper } : { kind: "dev", upper, lower });

const digits = (v: number) => {
  for (let d = 0; d < 5; d++) if (Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6) return d;
  return 5;
};

/** přepsání stylu, které kótě dá toleranci; ostatní přepsání zůstanou. DIMTM má ve formátu DWG obrácené znaménko (kladné = minus). */
function overridesOf(m: DraftModel, e: DDimension, t: DimTol | null, nominal: number): Ov | undefined {
  const base = resolveDimStyle(m, e.style);
  const o: Ov = { ...e.overrides };
  const post = withFit(o.dimpost ?? base.dimpost ?? "", t?.kind === "fit" ? t.code : null);
  for (const k of ["dimtol", "dimlim", "dimtp", "dimtm", "dimtdec", "dimtzin", "dimpost"] as const) delete o[k];
  if (post !== (base.dimpost ?? "")) o.dimpost = post;
  const on = !t || t.kind === "fit" ? null : t.kind === "limits" ? "dimlim" : "dimtol";
  // styl, který tolerance zapíná sám, se u této kóty musí vypnout výslovně
  for (const k of ["dimtol", "dimlim"] as const) if (k === on) o[k] = true;
  else if (base[k]) o[k] = false;
  if (t && t.kind !== "fit") {
    const [up, lo] = t.kind === "sym" ? [t.v, -t.v] : t.kind === "dev" ? [t.upper, t.lower] : [t.max - nominal, t.min - nominal];
    const shown = t.kind === "limits" ? [t.max, t.min] : [up, lo];
    Object.assign(o, { dimtp: r9(up), dimtm: r9(-lo), dimtdec: Math.max(...shown.map(digits)), /* nula se píše bez míst (ISO 129-1) */ dimtzin: t.kind !== "limits" && (!up || !lo) ? 8 : 0 });
  }
  if (e.kind === "angular" || e.kind === "angular3") {
    // u úhlu platí počet míst DIMADEC i pro úchylky: bez něj by ±0,5° bylo na výkresu jako ±1
    if (e.overrides?.dimtol) for (const k of ["dimadec", "dimazin"] as const) delete o[k];
    if (t && t.kind !== "fit") {
      const st = resolveDimStyle(m, e.style, o);
      const need = o.dimtdec ?? 0;
      const has = st.dimadec < 0 ? st.dimdec : st.dimadec;
      if (need > has) Object.assign(o, { dimadec: need, dimazin: st.dimazin | 2 });
    }
  }
  return Object.keys(o).length ? o : undefined;
}

const NUM = String.raw`\d+(?:[.,]\d+)?`;
/** odebere z textu kóty toleranci; ostatní text (počet děr, poznámka) nechá */
function bareText(s0: string): string {
  let s = s0;
  const stack = String.raw`\\S[^;^/#]*[\^/#][^;]*;`;
  s = s.replace(new RegExp(String.raw`\s*\{(?:\\[ACHQTWcfhqtw][^;]*;)*\s*${stack}\s*\}`, "g"), "").replace(new RegExp(String.raw`\s*(?:\\H[^;]*;)?${stack}`, "g"), "");
  s = s.replace(new RegExp(String.raw`\s*(?:%%[pP]|±|\\U\+00[bB]1)\s*${NUM}°?`, "g"), "");
  s = s.replace(new RegExp(String.raw`(<>|\d)\s*[+\-−]\s*${NUM}(?:\s*/?\s*[+\-−]?\s*${NUM})?(?![\d.,])`), "$1");
  return s.replace(new RegExp(String.raw`(<>|\d)\s+${CODE}`), (all, a: string) => (parseDimTol(all.slice(a.length)) ? a : all));
}
/** tolerance do ručně přepsaného textu – proměnné by se v něm neukázaly */
function mtextTol(t: DimTol): string {
  if (t.kind === "fit") return ` ${t.code}`;
  if (t.kind === "sym") return `%%p${fmtDimTol(t).slice(1)}`;
  if (t.kind === "dev") return `{\\H0.7x;\\S${ascii(signText(t.upper))}^${ascii(signText(t.lower))};}`;
  throw new Error(tr("kóta má ručně přepsaný text, mezní rozměry do něj nejdou – vraťte jí naměřenou hodnotu (text „<>“)"));
}
const ascii = (s: string) => s.replace("−", "-");

/** kóta s novou tolerancí (null = bez); nejde-li dát, vyhodí důvod */
export function writeDimTol(m: DraftModel, e: DDimension, t: DimTol | null): DDimension {
  const { nominal, angular } = readDimTol(m, e);
  if (angular && t?.kind === "fit") throw new Error(tr("úhlová kóta uložení {0} mít nemůže – zadejte ± nebo úchylky ve stupních", t.code));
  // pole ISO 286 platí pro milimetry; úchylky a meze jsou v jednotkách výkresu
  const why = t && (angular ? (t.kind === "dev" && !(t.upper > t.lower)) || (t.kind === "sym" && !(t.v > 0)) || (t.kind === "limits" && !(t.max > t.min)) ? dimTolImplausible(t, 0) : null : dimTolImplausible(t, t.kind === "fit" ? nominal * unitMm(m) : nominal));
  if (why) throw new Error(`${tr("kóta {0}", e.id)}: ${why}`);
  const n: DDimension = { ...e };
  let literal = false;
  if (e.text?.trim()) {
    let s = bareText(e.text);
    if (!s.includes("<>")) {
      const i = parseDimText(s);
      // opsaná skutečná hodnota se vrátí na naměřenou, jiný text (přepsané číslo, závit) zůstane
      if (!i.thread && !i.chamfer && !i.count && !i.reference && checkDimText(i, nominal) === "ok") s = s.replace(/(?:%%[cC]|\\U\+2205|[Ø⌀∅R]\s*)?\d+(?:[.,]\d+)?°?/, "<>");
      else literal = true;
    }
    if (literal && t) s += mtextTol(t);
    if (s.trim() === "<>") delete n.text;
    else n.text = s;
  }
  const o = overridesOf(m, e, literal ? null : t, nominal);
  if (o) n.overrides = o;
  else delete n.overrides;
  // text se dvěma řádky je vyšší: posune se tak, aby zůstal celý nad čarou
  const at = keepDimText(e, n, { model: m });
  if (at) n.textPos = at;
  // text z původního souboru už neplatí
  const x = (n as { ext?: Record<string, unknown> }).ext;
  if (x?.shown !== undefined) {
    const { shown: _s, shownAt: _a, ...rest } = x;
    (n as { ext?: unknown }).ext = rest;
  }
  return n;
}

/** přečte toleranci, jak ji píše dílna: ±0,1 · 0,1 · +0,2 -0,1 · +0,3/+0,1 · 0/-0,2 · H7 · (25,2/24,9) · meze 25,2 24,9 · bez */
export function readTol(s0: string): DimTol | null {
  const s = s0.trim().replace(/^\+-|^\+\/-/, "±");
  if (/^(bez|none|ohne|0)$/i.test(s)) return null;
  const lim = new RegExp(String.raw`^${LIMIT_WORD}\s+(${NUM})\s*(?:[/;]|\s|-)\s*(${NUM})$`, "i").exec(s);
  const t = parseDimTol(lim ? `(${lim[1]}/${lim[2]})` : /^\d+([.,]\d+)?$/.test(s) ? `±${s}` : s.replace(/;/g, " "));
  if (!t) throw new Error(tr("tolerance „{0}“ není čitelná – napište ±0,1, +0,2 -0,1, +0,3 +0,1, -0,1 -0,3, H7 nebo meze 25,2 24,9", s0));
  return t;
}
export const LIMIT_WORD = String.raw`(?:meze|limits|grenzma(?:ß|ss)e|grenzen)`;

/** náhled zápisu do okna: před hodnotou, hodnota, za ní, nebo nad sebou */
export function dimLook(m: DraftModel, e: DDimension): { main: string; up?: string; lo?: string } {
  const s = dimGeom(e, { model: m }).text.replace(/%%c/gi, "⌀").replace(/%%p/gi, "±").replace(/%%d/gi, "°").replace(/\\U\+2205/gi, "⌀");
  const k = /\\S([^;^/#]*)[\^/#]([^;]*);/.exec(s);
  const main = s.replace(/\{(?:\\H[^;]*;)?\\S[^;]*;\}/, "").replace(/\\[ACHQTWcfhqtw][^;]*;|\\[LlOoKk]|[{}]/g, "").replace(/\\P/g, " ");
  return { main, ...(k ? { up: k[1], lo: k[2] } : {}) };
}
