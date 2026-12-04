/**
 * Příkazy okna 2D výkresu (vlna 24, kolo 4, stopa b – textové cesty ovladačů stavového řádku a panelu, 2DP-*):
 *
 *   režimy [mřížka|krok|ortho|polární|uchop [zap|vyp]] [úhel N] [uchop <druhy…>] [pozadí tmavé|světlé]
 *                                      = MŘÍŽKA F7, KROK F9, ORTHO F8, POLÁRNÍ F10 (+ přírůstek), UCHOP F3 (+ druhy), TMAVÉ / SVĚTLÉ
 *   panel vlastnosti|hladiny|styly|dwg|bloky|stránka|tisk|zavřít   = tlačítko panelu / záložky panelu / křížek
 *   historie [N] [rozbalit|sbalit]     = F2 (rozbalit historii příkazového řádku) + výpis zadaných příkazů
 *
 * Stav a okno: cad/draft/ui-state.ts. Bez otevřeného okna 2D výkresu (CLI, HTTP, záložka není aktivní) se nic nezmění:
 * příkaz vypíše stav a ℹ „bez okna 2D výkresu nemá příkaz účinek“ – nikdy tichý ✓.
 */
import { tr } from "../i18n";
import { registerCommand, type CmdCtx } from "./commands";
import type { SnapKind } from "./kinds";
import { DRAFT_PANELS, draftPrefs, draftViewOpen, requestDraftView, setDraftPrefs, SNAP_KINDS, type DraftPrefs } from "./ui-state";
import { evalNumber } from "./units";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[_]/g, "-");
const W = (...w: string[]) => new Set(w.map(fold));

const ON = W("zap", "zapnout", "zapnuto", "ano", "on", "yes", "ein", "an", "ja", "1");
const OFF = W("vyp", "vypnout", "vypnuto", "ne", "off", "no", "aus", "nein", "0");
type PrefKey = "grid" | "gridSnap" | "ortho" | "polar" | "osnap" | "dark";
const KEYS: [PrefKey, Set<string>][] = [
  ["grid", W("mřížka", "mrizka", "grid", "raster", "gridmode", "f7")],
  ["gridSnap", W("krok", "snap", "fang", "snapmode", "f9")],
  ["ortho", W("ortho", "orthomode", "f8")],
  ["polar", W("polární", "polarni", "polar", "polarmode", "f10")],
  ["osnap", W("uchop", "uchopení", "uchopeni", "osnap", "objektfang", "ofang", "osmode", "f3")],
  ["dark", W("pozadí", "pozadi", "background", "hintergrund")],
];
const DARK = W("tmavé", "tmave", "tmavý", "tmavy", "dark", "dunkel");
const LIGHT = W("světlé", "svetle", "světlý", "svetly", "light", "hell");
const ANGLE = W("úhel", "uhel", "přírůstek", "prirustek", "angle", "increment", "winkel", "inkrement");
const ALL = W("vše", "vse", "všechny", "vsechny", "all", "alle");
const NONE = W("žádné", "zadne", "nic", "none", "keine");

/** druhy uchopení: kód AutoCADu a slova cs / en / de */
const SNAP_WORDS: Record<SnapKind, string[]> = {
  end: ["koncový", "koncovy", "konec", "koncový-bod", "endpoint", "end", "endpunkt"],
  mid: ["polovina", "střed-úsečky", "midpoint", "mid", "mittelpunkt"],
  cen: ["střed", "stred", "center", "cen", "zentrum"],
  qua: ["kvadrant", "quadrant", "qua"],
  int: ["průsečík", "prusecik", "intersection", "int", "schnittpunkt"],
  per: ["kolmo", "perpendicular", "per", "lot"],
  tan: ["tečně", "tecne", "tečna", "tangent", "tan", "tangente"],
  nea: ["nejbližší", "nejblizsi", "nearest", "nea", "nächster", "naechster"],
  nod: ["uzel", "node", "nod", "knoten"],
  ins: ["vložení", "vlozeni", "bod-vložení", "insertion", "ins", "basispunkt", "einfügepunkt"],
  ext: ["prodloužení", "extension", "ext", "verlängerung"],
  app: ["zdánlivý", "apparent", "app", "scheinbar"],
};
const snapKindOf = (t: string): SnapKind | null => {
  const f = fold(t);
  for (const k of SNAP_KINDS) if (SNAP_WORDS[k].some((w) => fold(w) === f)) return k;
  return null;
};
const SNAP_NAME: Record<SnapKind, () => string> = {
  end: () => tr("koncový bod"),
  mid: () => tr("polovina"),
  cen: () => tr("střed"),
  qua: () => tr("kvadrant"),
  int: () => tr("průsečík"),
  per: () => tr("kolmo"),
  tan: () => tr("tečně"),
  nea: () => tr("nejbližší"),
  nod: () => tr("uzel"),
  ins: () => tr("bod vložení"),
  ext: () => tr("prodloužení"),
  app: () => tr("zdánlivý průsečík"),
};
const onOff = (v: boolean) => (v ? tr("zap") : tr("vyp"));

/** stav přepínačů jedním řádkem (stejné názvy jako tlačítka stavového řádku) */
export function prefsText(p: DraftPrefs): string {
  return [
    `${tr("MŘÍŽKA")} ${onOff(p.grid)} (F7)`,
    `${tr("KROK")} ${onOff(p.gridSnap)} (F9)`,
    `ORTHO ${onOff(p.ortho)} (F8)`,
    `${tr("POLÁRNÍ {0}°", String(p.polarInc).replace(".", ","))} ${onOff(p.polar)} (F10)`,
    `${tr("UCHOP")} ${onOff(p.osnap)} (F3: ${p.osmodes.map((k) => SNAP_NAME[k]()).join(", ") || tr("žádný druh")})`,
    `${tr("POZADÍ")} ${p.dark ? tr("tmavé") : tr("světlé")}`,
  ].join(" · ");
}

const USAGE_MODES = () => tr("režimy [mřížka|krok|ortho|polární|uchop [zap|vyp]] [polární úhel 30] [uchop koncový střed průsečík …|vše] [pozadí tmavé|světlé]");

/** rozbor voleb `režimy …` → změna přepínačů (bez zap / vyp = přepnout jako klávesa F) */
export function parseModes(args: string[], cur: DraftPrefs): Partial<DraftPrefs> {
  const patch: Partial<DraftPrefs> = {};
  const val = (k: PrefKey): boolean => (patch[k] ?? cur[k]) as boolean;
  for (let i = 0; i < args.length; i++) {
    const f = fold(args[i]);
    if (DARK.has(f) || LIGHT.has(f)) {
      patch.dark = DARK.has(f);
      continue;
    }
    const key = KEYS.find(([, ws]) => ws.has(f))?.[0];
    if (!key) throw new Error(tr("režimy: neznámé slovo „{0}“ – {1}", args[i], USAGE_MODES()));
    const nx = args[i + 1] !== undefined ? fold(args[i + 1]) : "";
    if (key === "dark") {
      if (!DARK.has(nx) && !LIGHT.has(nx)) throw new Error(tr("režimy pozadí: tmavé nebo světlé – ne „{0}“", args[i + 1] ?? ""));
      patch.dark = DARK.has(nx);
      i++;
      continue;
    }
    if (ON.has(nx) || OFF.has(nx)) {
      patch[key] = ON.has(nx);
      i++;
    } else if (!(key === "polar" && (ANGLE.has(nx) || Number.isFinite(evalNumber(args[i + 1] ?? "")))) && !(key === "osnap" && (snapKindOf(args[i + 1] ?? "") || ALL.has(nx) || NONE.has(nx)))) {
      patch[key] = !val(key); // jako klávesa F: přepnout
    }
    if (key === "ortho" && patch.ortho) patch.polar = false;
    if (key === "polar" && patch.polar) patch.ortho = false;
    if (key === "polar") {
      // přírůstek: „polární úhel 30“ nebo „polární 30“ – jen kladný úhel do 90°, nic se tiše neopraví
      let j = i + 1;
      if (ANGLE.has(fold(args[j] ?? ""))) j++;
      const raw = args[j];
      const v = raw !== undefined ? evalNumber(raw.replace("°", "").replace(",", ".")) : NaN;
      if (j > i + 1 && !Number.isFinite(v)) throw new Error(tr("režimy polární úhel: chybí číslo (stupně) – nabídka {0}", "5, 10, 15, 22,5, 30, 45, 90"));
      if (Number.isFinite(v)) {
        if (!(v > 0 && v <= 90)) throw new Error(tr("režimy polární úhel: 0 < úhel ≤ 90° – ne „{0}“ (nabídka {1})", raw ?? "", "5, 10, 15, 22,5, 30, 45, 90"));
        patch.polarInc = v;
        patch.polar = true;
        patch.ortho = false;
        i = j;
      }
    }
    if (key === "osnap") {
      // druhy uchopení: „uchop koncový střed průsečík“ = přesně tyto druhy (zapne UCHOP), „vše“, „žádné“
      const kinds: SnapKind[] = [];
      let j = i + 1;
      for (; j < args.length; j++) {
        const g = fold(args[j]);
        if (ALL.has(g)) kinds.push(...SNAP_KINDS);
        else if (NONE.has(g)) kinds.length = 0;
        else {
          const k = snapKindOf(args[j]);
          if (!k) break;
          kinds.push(k);
        }
      }
      if (j > i + 1) {
        const none = NONE.has(fold(args[j - 1]));
        patch.osmodes = [...new Set(kinds)];
        patch.osnap = !none && kinds.length > 0;
        i = j - 1;
      }
    }
  }
  return patch;
}

const noView = (c: CmdCtx, what: string) => c.log(tr("ℹ bez okna 2D výkresu nemá příkaz účinek: {0} – otevřete záložku 2D výkresu v aplikaci", what));

registerCommand({
  id: "DSETTINGS",
  names: { cs: ["režimy", "kreslicí-režimy"], en: ["dsettings", "modes", "drafting-settings"], de: ["zeichenmodi", "zeichnungseinstellungen"] },
  alias: ["DS"],
  group: "view",
  readonly: true,
  desc: () => tr("přepínače stavového řádku jako tlačítka a klávesy F: MŘÍŽKA (F7), KROK (F9), ORTHO (F8), POLÁRNÍ (F10) s přírůstkem, UCHOP (F3) s druhy, tmavé / světlé pozadí; bez voleb = výpis stavu; bez zap / vyp = přepnout"),
  usage: USAGE_MODES,
  line: (c, a) => {
    const cur = draftPrefs();
    if (!a.length) {
      c.out("prefs", cur);
      c.log(tr("Režimy okna 2D výkresu: {0}", prefsText(cur)));
      return;
    }
    const patch = parseModes(a, cur);
    if (!draftViewOpen()) {
      c.out("prefs", cur);
      noView(c, tr("režimy {0}", a.join(" ")));
      c.log(tr("Režimy okna 2D výkresu: {0}", prefsText(cur)));
      return;
    }
    const n = setDraftPrefs(patch);
    c.out("prefs", n);
    c.log(tr("✓ režimy: {0}", prefsText(n)));
  },
});

const panelOf = (t: string) => {
  const f = fold(t);
  return DRAFT_PANELS.find((p) => [p.id, ...p.cs, ...p.en, ...p.de].some((w) => fold(w) === f));
};
const CLOSE = W("zavřít", "zavrit", "skrýt", "skryt", "vyp", "close", "hide", "off", "schließen", "schliessen", "ausblenden", "aus");
const panelNames = () => DRAFT_PANELS.map((p) => p.cs[0]).join(", ");

registerCommand({
  id: "PANEL",
  names: { cs: ["panel"], en: ["panel"], de: ["panel", "palette"] },
  group: "view",
  readonly: true,
  desc: () => tr("otevře panel pracovní plochy (Vlastnosti, Hladiny, Styly poznámek, DWG / DXF, Bloky, Stránka, Tisk) nebo ho zavře – jako tlačítko panelu, záložky a křížek"),
  usage: () => tr("panel vlastnosti | panel hladiny | panel tisk | panel zavřít"),
  line: (c, a) => {
    if (!a.length) {
      c.out("panels", DRAFT_PANELS.map((p) => p.id));
      c.log(tr("Panely: {0} · zavřít = panel zavřít", panelNames()));
      return;
    }
    if (a.length > 1) throw new Error(tr("panel: jeden panel – {0}", panelNames()));
    const close = CLOSE.has(fold(a[0]));
    const p = close ? null : panelOf(a[0]);
    if (!close && !p) throw new Error(tr("panel: neznámý panel „{0}“ – {1}, zavřít", a[0], panelNames()));
    c.out("panel", p?.id ?? null);
    if (!requestDraftView({ panel: p?.id ?? null })) return noView(c, p ? tr("panel {0}", p.cs[0]) : tr("zavřít panel"));
    c.log(p ? tr("✓ panel {0} otevřen", p.cs[0]) : tr("✓ panel zavřen"));
  },
});

const EXPAND = W("rozbalit", "otevřít", "otevrit", "expand", "open", "aufklappen", "öffnen", "oeffnen");
const COLLAPSE = W("sbalit", "zavřít", "zavrit", "collapse", "close", "zuklappen", "schließen", "schliessen");

registerCommand({
  id: "HISTORY",
  names: { cs: ["historie", "historie-příkazů"], en: ["history", "textscr"], de: ["verlauf", "befehlsverlauf"] },
  group: "view",
  readonly: true,
  desc: () => tr("historie příkazového řádku (F2): vypíše posledních N zadaných příkazů (výchozí 20) a v okně historii rozbalí; „sbalit“ ji sbalí"),
  usage: () => tr("historie | historie 50 | historie sbalit"),
  line: (c, a) => {
    let n = 20;
    let open: boolean | null = null;
    for (const t of a) {
      const f = fold(t);
      if (EXPAND.has(f)) open = true;
      else if (COLLAPSE.has(f)) open = false;
      else {
        const v = evalNumber(t, true);
        if (!(Number.isInteger(v) && v > 0 && v <= 200)) throw new Error(tr("historie: počet řádků 1–200, rozbalit nebo sbalit – ne „{0}“", t));
        n = v;
      }
    }
    const hist = (c.session.hist ?? []).slice(-n);
    c.out("history", hist);
    if (open !== false) {
      c.log(tr("Historie příkazového řádku – posledních {0} z {1}:", hist.length, c.session.hist?.length ?? 0));
      hist.forEach((h, i) => c.log(`  ${(c.session.hist?.length ?? 0) - hist.length + i + 1}. ${h}`));
    }
    const shown = requestDraftView({ history: open !== false });
    if (shown) c.log(open === false ? tr("✓ historie sbalena") : tr("✓ historie rozbalena (F2)"));
    else if (open !== null) noView(c, open ? tr("rozbalit historii") : tr("sbalit historii"));
  },
});
