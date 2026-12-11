/**
 * Vlna 25, stopa mat (A18): šablonování a tažení textem tak, jak je člověk píše (dřív jen `prvek loft …` / `prvek sweep …`,
 * „šablonovat“ i „tažení“ byly neznámý příkaz):
 *   šablonovat|šablonuj|loft|ausformen "Skica 1" "Skica 2" [… ] [uzavřené] [přímkové] [odebrat|nové|průnik]
 *   tažení|táhnout|táhni|sweep|ziehen "Profil" po|podél|along|entlang "Dráha" [odebrat|nové|průnik]
 * Řádek se převede na totéž, co `prvek loft sketchIds=[…]` / `prvek sweep profileId=… pathId=…` (jedna cesta pro konzoli,
 * CLI i API). Bez názvů skic = chyba s ukázkou (nic se tiše nevybírá).
 */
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
