/**
 * Textové příkazy přesnosti a předání (vlna 25, kap. 4c.3–4c.5 a 4d plánu – R23, R24, A11, A21, A22):
 *
 *   překreslit "předloha.dxf"            redraw "ref.dxf"            nachzeichnen "vorlage.dxf"
 *   vymodelovat podle "předloha.dxf"     model from "ref.dxf"        modellieren nach "vorlage.dxf"
 *   výkres z modelu [A3|A2|…] [řez ano|ne]   drawing from model …    zeichnung aus modell …
 *   předat ["předávací zpráva"]          deliver ["message"]         übergeben ["Nachricht"]
 *   předat blokováno "důvod"             deliver blocked "reason"    übergeben blockiert "Grund"
 *   předat odblokovat                    deliver unblock             übergeben entsperren
 *   kóta aN odhad "souhlas: kdo, kdy" · kóta aN doplní zákazník · kóta aN odvozeno "…" · kóta aN zadal uživatel "…"
 *   kóta aN změna "50→45, důvod, kdo" · kóta aN zrušit · kóta aN zdroj · kóty zdroje   (EN dim …, DE maß …)
 *
 * Bez jádra a bez Reactu – čte ho rozbor řádků (agent.ts); provedení je v engine/ops/handover.ts.
 */
import { parseDimSourceLine, type DimSrcCmd } from "./dim-source";
import { tr } from "./i18n";
import { parseDeliverOut, type DeliverOut } from "./handover-outputs";
import { parseBriefLine } from "./w25gui/brief-check"; // vlna 25 kolo 4 (A21): zadání "…"
import { blockedNeedsReason, splitBlocked } from "./w25e/deliver-blocked"; // vlna 25 kolo 5: předat blokováno "důvod"
import { splitUnblock } from "./w25replay/blocked-state"; // vlna 25 kolo 6: předat odblokovat

export type HandoverCmd =
  | { op: "deliver"; msg?: string; /** vlna 25 a15b: výstupy předání (cad/handover-outputs.ts) */ out?: DeliverOut; /** vlna 25 kolo 5: `předat blokováno "důvod"` (w25e/deliver-blocked.ts) */ blocked?: string; /** vlna 25 kolo 6: `předat odblokovat` (w25replay/blocked-state.ts) */ unblock?: true }
  | { op: "redraw"; file: string; drawing: boolean }
  | { op: "fromModel"; sheet?: string; section?: boolean }
  | { op: "dimsrc"; cmd: DimSrcCmd }
  /** vlna 25 kolo 4 (A21): zadání uživatele doslova do deníku – předat s ním porovná rozměry (w25gui/brief-check.ts) */
  | { op: "brief"; text: string; /** kolo 13 (a21j): doplněk zadání `zadání doplnit "…"` */ amend?: true };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const quoted = (s: string): { q: string | null; rest: string } => {
  const m = /"([^"]*)"|„([^“”]*)[“”]/.exec(s);
  return m ? { q: m[1] ?? m[2] ?? "", rest: (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).trim() } : { q: null, rest: s.trim() };
};
const DELIVER = new Set(["předat", "predat", "deliver", "handover", "übergeben", "ubergeben", "uebergeben"].map(fold));
const REDRAW = new Set(["překreslit", "prekreslit", "redraw", "nachzeichnen"].map(fold));
const MODEL = new Set(["vymodelovat", "model", "modellieren"].map(fold));
const BY = new Set(["podle", "from", "nach", "by"].map(fold));
const DRAWING = new Set(["výkres", "vykres", "drawing", "zeichnung"].map(fold));
const FROM = new Set(["z", "from", "aus"].map(fold));
const MODELW = new Set(["modelu", "model", "modell"].map(fold));
const SECTION = new Set(["řez", "rez", "section", "schnitt"].map(fold));
const YES = new Set(["ano", "yes", "ja"].map(fold));
const NO = new Set(["ne", "no", "nein"].map(fold));
const SHEETS = /^(A[0-4])$/i;

/** řádek → příkaz; null = jiný příkaz */
export function parseHandoverLine(line: string): HandoverCmd | null {
  const t = line.trim();
  const first = fold(t.split(/\s+/)[0] ?? "");
  const brief = parseBriefLine(t);
  if (brief) return brief;
  if (DELIVER.has(first)) {
    const { q, rest } = quoted(t);
    const ub = splitUnblock(rest.split(/\s+/).slice(1));
    const bl = splitBlocked(ub.rest);
    const words = bl.rest;
    if (ub.unblock && bl.blocked) throw new Error(tr("předat: buď blokováno \"důvod\", nebo odblokovat – ne obojí"));
    const out = words.length ? parseDeliverOut(words) : {};
    if (!out) throw new Error(tr("předat: zpráva patří do uvozovek – předat \"odkaz, stav, souhrn protokolu\"; výstupy: předat pdf step odkaz"));
    if (out.bare && out.pdf) throw new Error(tr("předat bez výkresu: pdf je výkres – buď předat bez výkresu step, nebo předat pdf step"));
    if (bl.blocked && !q?.trim()) throw blockedNeedsReason();
    if (bl.blocked) return { op: "deliver", blocked: q!.trim(), ...(Object.keys(out).length ? { out } : {}) };
    return { op: "deliver", ...(q !== null ? { msg: q } : {}), ...(Object.keys(out).length ? { out } : {}), ...(ub.unblock ? { unblock: true as const } : {}) };
  }
  if (REDRAW.has(first) || (MODEL.has(first) && BY.has(fold(t.split(/\s+/)[1] ?? "")))) {
    const { q, rest } = quoted(t);
    const w = rest.split(/\s+/).filter(Boolean);
    const drawing = REDRAW.has(first);
    if (!q?.trim()) throw new Error(drawing ? tr("překreslit: chybí soubor předlohy v uvozovkách – překreslit \"předloha.dxf\"") : tr("vymodelovat podle: chybí soubor předlohy v uvozovkách – vymodelovat podle \"předloha.dxf\""));
    if (w.length > (drawing ? 1 : 2)) throw new Error(tr("{0}: nevyužitá slova „{1}“", t, w.slice(drawing ? 1 : 2).join(" ")));
    return { op: "redraw", file: q.trim(), drawing };
  }
  // samotné „vymodelovat“ / „modellieren“ je tentýž příkaz bez „podle“ – návod, ne „neznámý příkaz“ („model“ samo nechá být)
  if (MODEL.has(first) && first !== "model") throw new Error(tr("vymodelovat podle: chybí „podle“ a soubor předlohy – vymodelovat podle \"předloha.dxf\""));
  const w = t.split(/\s+/);
  if (DRAWING.has(first) && FROM.has(fold(w[1] ?? "")) && MODELW.has(fold(w[2] ?? ""))) {
    const out: Extract<HandoverCmd, { op: "fromModel" }> = { op: "fromModel" };
    for (let i = 3; i < w.length; i++) {
      const x = fold(w[i]);
      if (SHEETS.test(w[i])) out.sheet = w[i].toUpperCase();
      else if (SECTION.has(x) && (YES.has(fold(w[i + 1] ?? "")) || NO.has(fold(w[i + 1] ?? "")))) out.section = YES.has(fold(w[++i]));
      else throw new Error(tr("výkres z modelu: neznámé slovo „{0}“ – výkres z modelu [A4|A3|A2|A1|A0] [řez ano|ne]", w[i]));
    }
    return out;
  }
  const d = parseDimSourceLine(t);
  return d ? { op: "dimsrc", cmd: d } : null;
}

/** řádky tabulky textových příkazů (AGENT_COMMANDS) – návod pro AI, tahák, nápověda CLI */
export const HANDOVER_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  { cmd: "překreslit \"předloha.dxf\" · vymodelovat podle \"předloha.pdf\"", en: "redraw \"ref.dxf\" · model from \"ref.pdf\"", de: "nachzeichnen \"vorlage.dxf\" · modellieren nach \"vorlage.pdf\"", desc: tr("překreslení / model podle výkresu zákazníka jedním příkazem (R12, R24): zakázka, předloha, soupis s ID P1…; po vymodelování kontrolní výkres a protokol 1 : 1 kótu po kótě s rozdílem proti minulému protokolu a radou opravy přes strom (upravit \"prvek\" …); nic se nekreslí znovu") },
  { cmd: "výkres z modelu [A4|A3|A2|A1|A0] [řez ano|ne]", en: "drawing from model [A3] [section yes|no]", de: "zeichnung aus modell [A3] [schnitt ja|nein]", desc: tr("výrobní list z modelu (A11): pohledy, řez rotačního dílu, osy, Chytré kóty z geometrie s obecnými tolerancemi ISO 2768-mK a vazba na revizi modelu; po změně modelu výkres přepočítat přenese nové Ø a počty do pohledů, kót i PDF, list ze starší revize je VAZBA NA MODEL ODPOJENA") },
  { cmd: "kóty zdroje · kóta aN zdroj · kóta aN odhad \"souhlas: kdo, kdy\" · kóta aN doplní zákazník · kóta aN odvozeno \"…\" · kóta aN zadal uživatel \"…\" · kóta aN změna \"50→45, důvod, kdo\" · kóta aN zrušit", en: "dims sources · dim aN estimate \"consent: who, when\" · dim aN customer · dim aN derived \"…\" · dim aN user \"…\" · dim aN change \"50→45, reason, who\" · dim aN clear", de: "maße quellen · maß aN schätzung \"zustimmung: wer, wann\" · maß aN kunde · maß aN abgeleitet \"…\" · maß aN nutzer \"…\" · maß aN änderung \"50→45, grund, wer\" · maß aN löschen", desc: tr("zdroj každé kóty (R23): originál (položka předlohy), model, odvozeno, zadal uživatel, odhad, doplní zákazník, záměrná změna; kóta bez zdroje = NEZDŮVODNĚNÁ. Odhad jen se zapsaným souhlasem a s „?“ na výkresu, v tabulce kót k potvrzení, v PDF i v hlavičce STEP – stav K POTVRZENÍ, nikdy HOTOVO") },
  { cmd: "kóta aN doplní zákazník poloha|tolerance", en: "dim aN customer position|tolerance", de: "maß aN kunde lage|toleranz", desc: tr("„?“ jen u části kóty (A21): tolerance polohy ⌖ nebo tolerance chybí v zadání, rozměr je daný – na výkresu „2× Ø6 H7 (poloha?)“ i v tabulce kót k potvrzení, výkres K POTVRZENÍ; kóta aN zrušit zruší obojí") },
  { cmd: "předat blokováno \"důvod\"", en: "deliver blocked \"reason\"", de: "übergeben blockiert \"Grund\"", desc: tr("nativní BLOKOVÁNO s důvodem: co v MCADu dokončit nejde (chybí podklad, MCAD to neumí, výpočet mimo rozsah) – předání proběhne s protokolem, stav vždy BLOKOVÁNO, důvod je první otevřený bod (J verified=0); místo „BLOKOVÁNO“ ve zprávě nebo v souboru vedle; pak nahlas (mcad report)") },
  { cmd: "předat odblokovat", en: "deliver unblock", de: "übergeben entsperren", desc: tr("zruší trvalé BLOKOVÁNO zakázky (předat blokováno platí i v dalších bězích, dokud ho agent takto nezmění) a provede běžné předání") },
  { cmd: "zadání \"věta uživatele doslova\"", en: "brief \"user's words verbatim\"", de: "vorgabe \"Worte des Nutzers wörtlich\"", desc: tr("zadání uživatele doslova do deníku zakázky (A21), hned po zakázka začít; předat s ním (a s předlohou) porovná každý rozměr modelu a výkresu – rozměr, který v zadání není, je „doplněno agentem“ → K POTVRZENÍ; zakázka bez zadání i předlohy nikdy HOTOVO; „rozměry dle uvážení“ v zadání je dovolí") },
  { cmd: "zadání doplnit \"pokyn zákazníka doslova\"", en: "brief amend \"customer instruction verbatim\"", de: "vorgabe ergänzen \"Anweisung des Kunden wörtlich\"", desc: tr("změna na pokyn zákazníka (A21): doplněk zadání jen přidává – původní zadání zůstává celé; předat porovná model se zadáním i doplňkem (změnu musí model mít, jinak NESHODA) a doplněk doslova vypíše v předávací zprávě v oddílu Změny zadání; splněný doplněk = HOTOVO, kdežto druhé zadání \"…\" (přepis) je K POTVRZENÍ") },
  { cmd: "předat bez výkresu [step] [odkaz]", en: "deliver without drawing [step] [link]", de: "übergeben ohne zeichnung [step] [link]", desc: tr("předá jen model: napřed proběhne kontrola úplnosti (bez výkresu kontrola) a každá věc, která na modelu chybí, předání zastaví; předání s výkresem se tím nemění") },
  { cmd: "předat [pdf] [step] [odkaz] [\"zpráva\"]", en: "deliver [pdf] [step] [link] [\"message\"]", de: "übergeben [pdf] [step] [link] [\"Nachricht\"]", desc: tr("předání výsledku protokolem (R24): model = výkres = originál kótu po kótě, souhrn SHODA / NESHODA / CHYBÍ / NEČITELNÉ / ODHAD / ZMĚNA / NEZDŮVODNĚNÉ, původ a stav HOTOVO / K POTVRZENÍ / BLOKOVÁNO; zpráva se žádostí o kontrolu („zkontrolujte si to“) nebo s tvrzením bez zeleného protokolu = ✗") },
];
