/**
 * Vlna 25, stopa mat (A18): šablonování a tažení textem tak, jak je člověk píše (dřív jen `prvek loft …` / `prvek sweep …`,
 * „šablonovat“ i „tažení“ byly neznámý příkaz):
 *   šablonovat|šablonuj|loft|ausformen "Skica 1" "Skica 2" [… ] [uzavřené] [přímkové] [odebrat|nové|průnik]
 *   tažení|táhnout|táhni|sweep|ziehen "Profil" po|podél|along|entlang "Dráha" [odebrat|nové|průnik]
 * Řádek se převede na totéž, co `prvek loft sketchIds=[…]` / `prvek sweep profileId=… pathId=…` (jedna cesta pro konzoli,
 * CLI i API). Bez názvů skic = chyba s ukázkou (nic se tiše nevybírá).
 */
import { typoOf } from "./agent-human";
import { tr } from "./i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w.map(fold));
/** hlavy příkazů (matice variant je zkouší všechny – w25mat/matrix-variants.ts) */
export const LOFT_HEADS = ["šablonovat", "šablonuj", "šablonování", "loft", "ausformen"];
export const SWEEP_HEADS = ["tažení", "táhnout", "táhni", "sweep", "ziehen", "zug"];
const LOFT = set(...LOFT_HEADS);
const SWEEP = set(...SWEEP_HEADS);
const ALONG = set("po", "podél", "along", "entlang", "path", "dráha", "dráhou", "pfad");
const SKETCHW = set("skici", "skicy", "skica", "sketches", "sketch", "skizzen", "skizze", "profil", "profile", "profily");
const MODES: Record<string, string> = { cut: "cut", newbody: "new", intersect: "intersect", add: "add" };
const q = (s: string) => JSON.stringify(s);

export const loftUsage = () => tr("šablonovat \"Skica 1\" \"Skica 2\" [\"Skica 3\" …] [uzavřené] [přímkové] [odebrat|nové]");
export const sweepUsage = () => tr("tažení \"Profil\" po \"Dráha\" [odebrat|nové]");

/** slova řádku: [text, v uvozovkách?] */
function words(line: string): [string, boolean][] {
  const out: [string, boolean][] = [];
  const re = /"([^"]*)"|„([^“”]*)[“”]|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push(m[4] !== undefined ? [m[4], false] : [m[1] ?? m[2] ?? m[3], true]);
  return out;
}

/**
 * řádek → řádek `prvek …`; null = jiný příkaz. `canon` = kanonizace slova (agent.ts), `typo` = nejbližší klíčové slovo
 * k překlepu (agent-human.ts) – neznámé slovo BEZ uvozovek je chyba s radou (názvy skic se píší v uvozovkách).
 */
export function loftSweepLine(line: string, canon: (t: string) => string, typo: (w: string) => string | null): string | null {
  const ws = words(line);
  const head = fold(ws[0]?.[0] ?? "");
  const loft = LOFT.has(head);
  if (!loft && !SWEEP.has(head)) return null;
  const names: string[] = [];
  let mode = "";
  const flags: string[] = [];
  for (const [t, quoted] of ws.slice(1)) {
    const f = fold(t);
    if (quoted) {
      names.push(t);
      continue;
    }
    const c = canon(t);
    if (MODES[c] !== undefined) mode = MODES[c];
    else if (loft && (c === "closed" || f === "uzavrene" || f === "geschlossen")) flags.push("closed=ano");
    else if (loft && (f === "primkove" || f === "ruled" || c === "linear" || f === "geradlinig")) flags.push("ruled=ano");
    else if (loft && (f === "hladce" || f === "smooth" || f === "glatt")) flags.push("smooth=ano");
    else if (SKETCHW.has(f) || (!loft && ALONG.has(f))) continue;
    else {
      const hint = typo(t);
      throw new Error(
        hint
          ? tr("{0}: neznámé slovo „{1}“ – myslíte „{2}“? Názvy skic pište v uvozovkách: {3}", ws[0][0], t, hint, loft ? loftUsage() : sweepUsage())
          : tr("{0}: neznámé slovo „{1}“ – názvy skic pište v uvozovkách: {2}", ws[0][0], t, loft ? loftUsage() : sweepUsage()),
      );
    }
  }
  // přidat = výchozí režim (zapisuje se jen jiný režim, aby „… přidat“ a bez volby daly totéž)
  const m = mode && mode !== "add" ? ` mode=${mode}` : "";
  if (loft) {
    if (names.length < 2) throw new Error(tr("šablonovat potřebuje aspoň dvě skici (průřezy) jménem: {0}", loftUsage()));
    return `prvek loft sketchIds=[${names.map(q).join(",")}]${m}${flags.length ? " " + flags.join(" ") : ""}`;
  }
  if (names.length !== 2) throw new Error(tr("tažení potřebuje profil a dráhu jménem: {0}", sweepUsage()));
  return `prvek sweep profileId=${q(names[0])} pathId=${q(names[1])}${m}`;
}

/*
 * Pole po křivce textem (vlna 25, A18; dřív jen `prvek pattern kind=curve …`, „pole podle křivky …“ hlásilo „pole potřebuje
 * počet a rozteč“):
 *   pole po křivce|podle křivky|podél křivky "Skica 1" N [rozteč P] [pevně|tečně]
 *   pattern along curve "Sketch 1" N [spacing P] [fixed|tangent] · muster entlang kurve "Skizze 1" N [abstand P] [fest]
 * → prvek pattern featureId=$last kind=curve sketchId="…" count=N [spacing=P] align=tangent|fixed
 * Opakuje se poslední prvek historie; leží-li skica dráhy až za ním, prvek se jmenuje: `… prvek "Válec 1"`.
 */
const CURVE = set("krivka", "krivce", "krivky", "krivku", "curve", "kurve", "path", "drahy", "draze");
const CURVE_FILL = set("po", "podle", "podel", "along", "entlang", "nach", "der", "die", "the", "a");
const FIXED = set("pevne", "pevně", "fixed", "fest", "posun", "jen posun");
const TANGENT = set("tecne", "tečně", "tecna", "tangent", "tangential", "tangentiell");
const SPACING = set("roztec", "rozteč", "spacing", "pitch", "step", "abstand", "krok");
const FEATW = set("prvek", "prvku", "feature", "element", "elements");
export const curveUsage = () => tr("pole po křivce \"Skica 1\" N [rozteč P] [pevně] [prvek \"Válec 1\"]");

export function curvePatternLine(line: string, canon: (t: string) => string): string | null {
  const ws = words(line);
  if (ws.length < 2 || canon(ws[0][0]) !== "pattern") return null;
  // druhé (nebo třetí po výplňovém slově) slovo musí být křivka – jinak je to jiné pole
  let i = 1;
  while (i < ws.length && !ws[i][1] && CURVE_FILL.has(fold(ws[i][0]))) i++;
  if (i >= ws.length || ws[i][1]) return null;
  if (!CURVE.has(fold(ws[i][0]))) {
    // překlep slova křivky (pole po křvice …) by tiše dal lineární pole – chyba s radou
    const show: Record<string, string> = { krivce: "křivce", krivky: "křivky", krivka: "křivka", curve: "curve", kurve: "kurve" };
    const t = i > 1 ? typoOf(ws[i][0], Object.keys(show)) : null;
    const hint = t ? show[t] : null;
    if (hint) throw new Error(tr("neznámé slovo „{0}“ – myslíte „{1}“? Nic se neprovedlo, opravte řádek ({2})", ws[i][0], hint, curveUsage()));
    return null;
  }
  i++;
  let name: string | null = null;
  let count: number | null = null;
  let spacing: number | null = null;
  let align = "tangent";
  let feature: string | null = null;
  const num = (t: string) => (/^-?\d+(?:[.,]\d+)?(?:mm)?$/i.test(t) ? parseFloat(t.replace(",", ".")) : NaN);
  for (; i < ws.length; i++) {
    const [t, quoted] = ws[i];
    const f = fold(t);
    if (!quoted && FEATW.has(f) && ws[i + 1]?.[1]) {
      feature = ws[++i][0];
    } else if (quoted) {
      if (name !== null) throw new Error(tr("pole po křivce: jen jedna skica dráhy – {0}", curveUsage()));
      name = t;
    } else if (SPACING.has(f)) {
      const v = num(ws[i + 1]?.[0] ?? "");
      if (!(v > 0)) throw new Error(tr("pole po křivce: rozteč musí být kladné číslo – {0}", curveUsage()));
      spacing = v;
      i++;
    } else if (FIXED.has(f)) align = "fixed";
    else if (TANGENT.has(f)) align = "tangent";
    else if (f === "mm" || CURVE_FILL.has(f) || SKETCHW.has(f)) continue;
    else if (Number.isFinite(num(t.replace(/(x|×|ks)$/i, ""))) && count === null) count = num(t.replace(/(x|×|ks)$/i, ""));
    else throw new Error(tr("pole po křivce: neznámé slovo „{0}“ – {1}", t, curveUsage()));
  }
  if (name === null) throw new Error(tr("pole po křivce: chybí skica dráhy v uvozovkách – {0}", curveUsage()));
  if (count === null || !Number.isInteger(count) || count < 1) throw new Error(tr("pole po křivce: počet kusů musí být celé kladné číslo – {0}", curveUsage()));
  return `prvek pattern featureId=${feature !== null ? q(feature) : "$last"} kind=curve sketchId=${q(name)} count=${count}${spacing !== null ? ` spacing=${spacing}` : ""} align=${align}`;
}
