/**
 * Vlna 24, kolo 4 (stopa b – mapa rozhraní DA-020 až DA-031): tlačítka karty Data › Soubor / Program bez textové cesty.
 *
 *   ukázka [nástroj | převodovka | svařenec | kryt | drážkovaná | přechod | čep | trubka | 1–8]   ukázka jako nový dokument v nové záložce
 *                                                                        (dřívější příruba, hřídel, úhelník, madlo dál fungují)
 *                                                                        (Data › Ukázky › Ukázkové díly); bez názvu = výpis
 *   program dokumentace | příručka | asistenti | paleta [hledat …] | úvodní obrazovka   Data › Program / Nápověda (bez slova = výpis)
 *
 * Rozbor je čistý (Node); provedení je v engine/ops/app.ts (ukázka a adresy i v CLI), okno aplikace otevře
 * agent-api-host.ts (paleta, úvodní obrazovka, nová záložka prohlížeče). Bez aplikace ℹ ui.no-view – nikdy tiché ✓.
 */
import { EXAMPLES, OLD_EXAMPLES, type Example } from "./defaults";
import { getLang, tr } from "./i18n";

export type AppWhat = "docs" | "manual" | "assistants" | "palette" | "start";
export type AppCmd =
  | { kind: "example"; id: string | null }
  | { kind: "app"; what: AppWhat | null; query?: string }
  /** `sestava rozložit [N %]` / `sestava složit` – rozložený pohled sestavy (ASM-VIEW-001); hodnota v % jako posuvník (0–300) */
  | { kind: "explode"; pct: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w.map(fold));

/** slova ukázek (cs / en / de); první slovo jazyka je název ve výpisu */
export const EXAMPLE_WORDS: Record<string, { cs: string[]; en: string[]; de: string[] }> = {
  tool: { cs: ["nástroj", "postupový", "postupový nástroj", "střižný nástroj"], en: ["tool", "die", "progressive die"], de: ["werkzeug", "folgeverbundwerkzeug"] },
  gearbox: { cs: ["převodovka", "převodovku"], en: ["gearbox", "reducer"], de: ["getriebe"] },
  weldment: { cs: ["svařenec", "stojan"], en: ["weldment"], de: ["schweißteil", "schweissbaugruppe"] },
  cover: { cs: ["kryt", "plech", "plechový kryt"], en: ["cover", "sheet"], de: ["haube", "blech", "abdeckung"] },
  gearshaft: { cs: ["drážkovaná", "drážkovaná hřídel", "hřídel převodovky"], en: ["gearshaft", "splined shaft"], de: ["keilwelle", "getriebewelle"] },
  flange: { cs: ["příruba", "přírubu", "dn50"], en: ["flange"], de: ["flansch"] },
  shaft: { cs: ["hřídel", "hřídelka"], en: ["shaft"], de: ["welle"] },
  bracket: { cs: ["úhelník", "konzola", "konzolu"], en: ["bracket", "angle"], de: ["winkel", "konsole"] },
  handle: { cs: ["madlo"], en: ["handle", "grip"], de: ["griff", "handgriff"] },
  bolt: { cs: ["čep", "m20"], en: ["bolt", "pin"], de: ["bolzen"] },
  tube: { cs: ["trubka", "trubkový rám", "rám"], en: ["tube", "tube frame", "frame"], de: ["rohr", "rohrrahmen", "rahmen"] },
  funnel: { cs: ["přechod", "přechodový", "přechodka"], en: ["transition", "funnel", "loft"], de: ["übergang", "trichter", "übergangsstück"] },
};
const EXAMPLE_HEADS = set("ukázka", "ukázku", "ukázky", "example", "examples", "sample", "beispiel", "beispiele");
const PROGRAM_HEADS = set("program", "programm", "app");
const WHAT: [Set<string>, AppWhat][] = [
  [set("dokumentace", "dokumentaci", "návod", "docs", "documentation", "help-web", "dokumentation", "doku", "anleitung"), "docs"],
  [set("příručka", "příručku", "pdf", "manual", "handbook", "handbuch"), "manual"],
  [set("asistenti", "asistent", "asistenty", "ai", "assistants", "assistant", "assistenten", "assistent", "ki"), "assistants"],
  [set("paleta", "paletu", "palette", "příkazy", "commands", "befehle", "befehlspalette"), "palette"],
  [set("úvodní", "úvod", "start", "home", "welcome", "startbildschirm", "startseite", "willkommen"), "start"],
];
const ASM_HEADS = set("sestava", "sestavu", "assembly", "baugruppe");
const EXPLODE = set("rozložit", "rozlož", "rozložení", "rozložený", "explode", "exploded", "explodieren", "explosion", "auseinanderziehen");
const COLLAPSE = set("složit", "slož", "sloz", "unexplode", "collapse", "zusammenfügen", "zusammenfuegen", "zusammensetzen");
/** výchozí rozložení tlačítka Rozložit (cad-app.tsx: 1,2 = 120 %) a rozsah posuvníku 0–300 % */
export const EXPLODE_DEFAULT = 120;
export const EXPLODE_MAX = 300;
export const explodeUsage = () => tr("sestava rozložit [0–{0} %] (bez čísla {1} % jako tlačítko Rozložit) · sestava složit", EXPLODE_MAX, EXPLODE_DEFAULT);

/** slova za „úvodní“ (obrazovka) se přeskočí */
const SCREEN = set("obrazovka", "obrazovku", "screen", "bildschirm", "seite");

/** název ukázky ve výpisu (jazyk rozhraní) */
export const exampleWord = (id: string) => {
  const w = EXAMPLE_WORDS[id];
  const l = getLang();
  return (w?.[l] ?? w?.cs ?? [id])[0];
};

/** ukázka podle čísla, id nebo slova (všechny jazyky); null = neznámá */
export function findExample(arg: string): Example | null {
  const a = fold(arg.trim());
  if (/^\d+$/.test(a)) return EXAMPLES[Number(a) - 1] ?? null;
  return [...EXAMPLES, ...OLD_EXAMPLES].find((e) => e.id === a || fold(e.label) === a || [...EXAMPLE_WORDS[e.id].cs, ...EXAMPLE_WORDS[e.id].en, ...EXAMPLE_WORDS[e.id].de].some((w) => fold(w) === a)) ?? null;
}

export const exampleUsage = () => tr("ukázka {0} (nebo číslo 1–{1}) – bez názvu výpis ukázek", EXAMPLES.map((e) => exampleWord(e.id)).join(" | "), EXAMPLES.length);
export const programUsage = () => tr("program dokumentace | příručka | asistenti | paleta [hledat …] | úvodní obrazovka");

/**
 * Rozbor řádku (všechna slova); null = jiný příkaz. Chybný zápis známého příkazu vyhodí chybu se zápisem (nikdy tichá oprava).
 */
export function parseAppCommand(tokens: string[]): AppCmd | null {
  const head = fold(tokens[0] ?? "");
  const rest = tokens.slice(1);
  if (EXAMPLE_HEADS.has(head)) {
    if (!rest.length) return { kind: "example", id: null };
    const arg = rest.join(" ").replace(/^["„“]|["„“]$/g, "");
    const ex = findExample(arg) ?? (rest.length > 1 ? findExample(rest[0]) : null);
    if (!ex) throw new Error(tr("neznámá ukázka „{0}“ – {1}", arg, exampleUsage()));
    if (rest.length > 1 && !findExample(arg)) throw new Error(tr("ukázka {0}: bez dalších voleb – {1}", rest[0], exampleUsage()));
    return { kind: "example", id: ex.id };
  }
  if (ASM_HEADS.has(head) && (EXPLODE.has(fold(rest[0] ?? "")) || COLLAPSE.has(fold(rest[0] ?? "")))) {
    if (COLLAPSE.has(fold(rest[0]))) {
      if (rest.length > 1) throw new Error(tr("sestava složit: bez dalších voleb – {0}", explodeUsage()));
      return { kind: "explode", pct: 0 };
    }
    const arg = rest.slice(1).join("").replace(/%$/, "").replace(",", ".");
    if (!arg) return { kind: "explode", pct: EXPLODE_DEFAULT };
    const v = Number(arg);
    if (!/^\d+(\.\d+)?$/.test(arg) || !(v >= 0 && v <= EXPLODE_MAX)) throw new Error(tr("sestava rozložit {0}: rozložení 0–{1} % (posuvník Rozložený pohled) – {2}", rest.slice(1).join(" "), EXPLODE_MAX, explodeUsage()));
    return { kind: "explode", pct: v };
  }
  if (PROGRAM_HEADS.has(head)) {
    if (!rest.length) return { kind: "app", what: null };
    const w = fold(rest[0]);
    const hit = WHAT.find(([s]) => s.has(w));
    if (!hit) throw new Error(tr("program {0}: neznámé slovo – {1}", rest[0], programUsage()));
    const more = rest.slice(1).filter((t, i) => !(hit[1] === "start" && i === 0 && SCREEN.has(fold(t))));
    if (hit[1] === "palette") {
      const q = more.join(" ").trim();
      return { kind: "app", what: "palette", ...(q ? { query: q } : {}) };
    }
    if (more.length) throw new Error(tr("program {0}: bez dalších voleb – {1}", rest[0], programUsage()));
    return { kind: "app", what: hit[1] };
  }
  return null;
}
