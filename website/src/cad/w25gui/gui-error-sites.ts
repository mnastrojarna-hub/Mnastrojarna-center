/**
 * Vlna 25, kolo 4 (stopa gui, A19 / HL-1): každá akce GUI, která uživateli ukáže ✗ nebo chybu, ji sama nahlásí
 * (`path=gui`). Kola 2 a 3 hlásila jen stavbu prvků (gui-auto-report) a export / import / výkres (w25hook). Tady je
 * INVENTÁŘ všech ostatních míst v components/cad, kde se chyba ukazuje (flash, setErr, setError, …): každé místo má
 * id, oblast a „řádek příkazu“ z pevného slovníku příkazů. Volání `reportGuiError("id", e)` stojí na tom místě
 * v komponentě; test (gui-error-sites.test.ts) projde zdrojáky a ověří, že každé zobrazení chyby má hlášení nebo
 * zdůvodněnou výjimku (GUI_ERROR_EXEMPT) a že každé id inventáře v souboru opravdu je.
 *
 * Izomorfní (bez DOM): z místa sestaví syntetický `RunReport` s jedním ✗ (kód `gui.<oblast>-failed`) a skriptem
 * z řádku místa; hlášení projde společným `AutoReporter.observe` – maskování, otisk (kód + typ + verze + příkaz)
 * a deduplikace jako u textu: jedno hlášení na otisk v relaci stránky. Text chyby, název dílu ani souboru do hlášení
 * nikdy nejde – jen kód oblasti a slova místa.
 */
import type { Entry, RunReport } from "../engine/protocol-types";

export type GuiArea = "model" | "sketch" | "drawing" | "export" | "import" | "share" | "open" | "print" | "console";
export const GUI_AREAS: readonly GuiArea[] = ["model", "sketch", "drawing", "export", "import", "share", "open", "print", "console"];
/** kód hlášení podle oblasti (export / import / výkres stejné jako w25hook/gui-action-report.ts) */
export const GUI_AREA_CODE: Record<GuiArea, string> = {
  model: "gui.model-failed",
  sketch: "gui.sketch-failed",
  drawing: "gui.drawing-error",
  export: "gui.export-failed",
  import: "gui.import-failed",
  share: "gui.share-failed",
  open: "gui.open-failed",
  print: "gui.print-failed",
  console: "gui.console-failed",
};

export type GuiErrorSite = {
  area: GuiArea;
  /** soubor pod src/components/cad (test ověří, že v něm volání s tímto id je) */
  file: string;
  /** „řádek příkazu“ místa – jen slova slovníku příkazů (maskování je nechá, otisky míst se liší) */
  line: string;
};

/** inventář míst GUI, která ukazují chybu a hlásí ji `reportGuiError` */
export const GUI_ERROR_SITES = {
  "export.project": { area: "export", file: "w28projekt/export-dialog.tsx", line: "export celý projekt" },
  "model.freedom": { area: "model", file: "w26m1-freedom.tsx", line: "sestava volnosti" },
  // modelování
  "model.asm-return": { area: "model", file: "cad-app.tsx", line: "sestava díl obnovit" },
  "model.mate-face": { area: "model", file: "cad-app.tsx", line: "sestava vazba plocha" },
  "model.mate-edge": { area: "model", file: "cad-app.tsx", line: "sestava vazba hrana" },
  "model.repick-face": { area: "model", file: "mate-repick.tsx", line: "vazba plocha" },
  "model.repick-edge": { area: "model", file: "mate-repick.tsx", line: "vazba hrana" },
  "model.asm-pick": { area: "model", file: "cad-app.tsx", line: "sestava vazba vrchol" },
  "model.asm-pattern": { area: "model", file: "cad-app.tsx", line: "sestava pole" },
  "model.asm-mirror": { area: "model", file: "cad-app.tsx", line: "sestava zrcadlit" },
  "model.inspect": { area: "model", file: "cad-app.tsx", line: "analýza" },
  "model.measure": { area: "model", file: "cad-app.tsx", line: "měřit" },
  "model.feature-faces": { area: "model", file: "cad-app.tsx", line: "prvek plocha" },
  "model.clash": { area: "model", file: "cad-app.tsx", line: "kolize" },
  "model.ext-feature": { area: "model", file: "cad-app.tsx", line: "prvek vložit" },
  "model.compare": { area: "model", file: "compare-dialog.tsx", line: "porovnat" },
  "model.compare-point": { area: "model", file: "compare-dialog.tsx", line: "porovnat vrchol" },
  "model.motion": { area: "model", file: "motion-panel.tsx", line: "pohyb" },
  "model.motion-fit": { area: "model", file: "motion-panel.tsx", line: "pohyb motor" },
  "model.gear": { area: "model", file: "gears/gear-wizard.tsx", line: "ozubení" },
  "model.gear-table": { area: "model", file: "ext/gears-text-ui.ts", line: "ozubení tabulka" },
  "model.library": { area: "model", file: "library-dialog.tsx", line: "katalog" },
  "model.sheetmetal-flat": { area: "model", file: "ext/sheetmetal-ui.tsx", line: "plech export dxf" },
  "model.sheetmetal-table": { area: "model", file: "ext/sheetmetal-ui.tsx", line: "plech tabulka" },
  "model.surface": { area: "model", file: "ext/surface-a-ui.tsx", line: "plocha kontrola" },
  "model.shape-preview": { area: "model", file: "w27rozvin/shape-form.tsx", line: "rozvin stav" },
  "model.unroll": { area: "model", file: "w27rozvin/face-panel.tsx", line: "rozvin plocha" },
  "model.tunnel": { area: "model", file: "tunnel-panel.tsx", line: "tunel" },
  "model.couple": { area: "model", file: "couple-panel.tsx", line: "souběh" },
  "model.channel": { area: "model", file: "channel-panel.tsx", line: "proudění" },
  "model.heat": { area: "model", file: "heat-panel.tsx", line: "teplo" },
  "model.calc-tasks": { area: "model", file: "calc-tasks.tsx", line: "výpočty přepočítat vše" },
  "model.strength": { area: "model", file: "strength-panel.tsx", line: "pevnost" },
  "model.dfm": { area: "model", file: "dfm-panel.tsx", line: "vyrobitelnost" },
  "model.motion-check": { area: "model", file: "w28pohyb/motion-check-row.tsx", line: "pohyb ověřit" },
  "model.mbd": { area: "model", file: "w28bezvykresu/mbd-panel.tsx", line: "tolerance plocha" },
  "outputs.links": { area: "export", file: "w28provazani/update-dialog.tsx", line: "aktualizovat výstupy" },
  "model.tech": { area: "model", file: "tech-panel.tsx", line: "podmínky" },
  "model.wall": { area: "model", file: "ext/advanced-ui.tsx", line: "analýza tloušťky" },
  // skica a 2D kreslení
  "sketch.csys": { area: "sketch", file: "cad-app.tsx", line: "skica rovina" },
  "sketch.underlay": { area: "sketch", file: "sketcher.tsx", line: "skica podklad" },
  "sketch.dxf": { area: "sketch", file: "sketch-dxf-import.tsx", line: "skica import dxf" },
  "sketch.draft-edit": { area: "sketch", file: "draft/draft-panels.tsx", line: "2d upravit" },
  "sketch.draft-layer": { area: "sketch", file: "draft/draft-workspace.tsx", line: "2d hladina" },
  "sketch.draft-annot": { area: "sketch", file: "draft/ui-annot.tsx", line: "2d text" },
  "sketch.draft-scale": { area: "sketch", file: "draft/ui-layout.tsx", line: "2d měřítko" },
  // výkres
  "drawing.reattach": { area: "drawing", file: "drawing-workspace.tsx", line: "výkres kóta" },
  "drawing.rows": { area: "drawing", file: "drawing-workspace.tsx", line: "výkres kóty zarovnat" },
  "drawing.compute": { area: "drawing", file: "drawing-workspace.tsx", line: "výkres list" },
  "drawing.title-import": { area: "drawing", file: "w28razitko/title-designer.tsx", line: "výkres vzhled-razítka dovoz" },
  "drawing.logo": { area: "drawing", file: "drawing-title-panel.tsx", line: "výkres logo" },
  "drawing.auto": { area: "drawing", file: "w26-drawing-auto.tsx", line: "výkres auto" }, // vlna 26: panel Výkres auto / hodnocení
  "drawing.part-plan": { area: "drawing", file: "asm-panel.tsx", line: "výkresy dílů" },
  // export / import
  "export.step-mail": { area: "export", file: "cad-app.tsx", line: "export step" },
  "export.part-data": { area: "export", file: "cad-app.tsx", line: "uložit" },
  "import.draft-io": { area: "import", file: "draft/ui-io.tsx", line: "2d import dxf" },
  "import.draft-insert": { area: "import", file: "draft/ui-io.tsx", line: "2d vložit" },
  // sdílení
  "share.create": { area: "share", file: "share-dialog.tsx", line: "sdílet odkaz" },
  "share.rights": { area: "share", file: "w28omezeni/sent-list.tsx", line: "odkaz práva" },
  "share.revoke": { area: "share", file: "share-dialog.tsx", line: "sdílet odkaz smazat" },
  "share.origin": { area: "share", file: "share-origin-badge.tsx", line: "odkaz ověřit" },
  "share.live": { area: "share", file: "live/use-live.ts", line: "sdílet stav" },
  // otevření souboru / odkazu
  "open.recent": { area: "open", file: "cad-app.tsx", line: "otevřít soubor" },
  "open.share": { area: "open", file: "cad-app.tsx", line: "otevřít odkaz" },
  "open.script": { area: "open", file: "w27mcp/script-link.tsx", line: "otevřít skript" },
  "open.share-code": { area: "open", file: "share-code-dialog.tsx", line: "otevřít kód" },
  "open.asm-parts": { area: "open", file: "cad-app.tsx", line: "otevřít sestava" },
  "open.cloud": { area: "open", file: "cad-app.tsx", line: "mezipaměť odkaz" },
  "open.example": { area: "open", file: "cad-app.tsx", line: "ukázka" },
  "share.cloud": { area: "share", file: "w26-cloud.tsx", line: "mezipaměť uložit" },
  "share.billing": { area: "share", file: "w28tarify/parts.tsx", line: "nastavení stav" }, // vlna 28: závada serveru tarifů
  "open.exact-body": { area: "open", file: "w26vykon-light.tsx", line: "otevřít sestava díl" },
  "model.perf-measure": { area: "model", file: "w26vykon-sample.tsx", line: "sestava kolize" },
  "share.perf-send": { area: "share", file: "w26vykon-sample.tsx", line: "nahlásit" },
  // tisk
  "print.sheets": { area: "print", file: "drawing-workspace.tsx", line: "výkres pdf" },
  "print.draft-plot": { area: "print", file: "draft/ui-layout.tsx", line: "2d pdf" },
  "print.draft-verify": { area: "print", file: "draft/ui-layout.tsx", line: "2d ověřit-pdf" },
  // konzole
  "model.bolt-circle": { area: "model", file: "w26menu/bolt-circle-dialog.tsx", line: "díra polárně" },
  "console.job-attach": { area: "console", file: "w26menu/job-panel.tsx", line: "zakázka ověřit" },
  "console.attach": { area: "console", file: "agent-console.tsx", line: "soubor vložit" },
} as const satisfies Record<string, GuiErrorSite>;

export type GuiSiteId = keyof typeof GUI_ERROR_SITES;

/**
 * Zobrazení chyby bez `reportGuiError` – každé se zdůvodněním. `snippet` je kus řádku zobrazení (test ho hledá
 * v řádcích, které skener označí); výjimka, kterou žádný řádek nepotřebuje, test shodí.
 */
export const GUI_ERROR_EXEMPT: readonly { file: string; snippet: string; reason: string }[] = [
  // textové běhy: ✗ běhu hlásí běh sám (browserAutoReport, path console / api), pád běhu browserCrashReport v runAgentText
  { file: "*", snippet: "runAgentRef.current(", reason: "textový běh – hlásí běh sám" },
  { file: "*", snippet: "onRunText(", reason: "textový běh – hlásí běh sám" },
  { file: "agent-console.tsx", snippet: "setOut(`✗ ${(e as Error).message}`, id)", reason: "pád běhu konzole hlásí runAgentText (browserCrashReport)" },
  { file: "w28bezvykresu/mbd-panel.tsx", snippet: "setMsg({ ok: false, t: e instanceof Error ? e.message : String(e) })", reason: "vybraný soubor není barevná tabulka – důvod vstupu, ne chyba programu" },
  { file: "asm-weld-dialog.tsx", snippet: "setMsg({ ok: false, text: (e as Error).message })", reason: "příkaz `sestava svar` je textový běh – hlásí běh sám" },
  { file: "outputs-panel.tsx", snippet: "setLast((e as Error).message)", reason: "`přepočítat vše` je textový běh – hlásí běh sám" },
  { file: "reference-panel.tsx", snippet: "setOut([`✗ ${e instanceof Error ? e.message : String(e)}`])", reason: "příkazy předlohy jsou textový běh – hlásí běh sám" },
  { file: "springs/spring-between.tsx", snippet: "o.flash((e as Error).message)", reason: "pružina mezi plochami je textový běh – hlásí běh sám" },
  { file: "tunnel-panel.tsx", snippet: "if (e instanceof TunnelInput) return setErr(bare(e.message)); // zadání, které spočítat nejde – věta pro uživatele", reason: "moc rychlý proud, prázdný nebo rozbitý díl – špatný vstup uživatele; jiné chyby hlásí model.tunnel" },
  { file: "couple-panel.tsx", snippet: "if (e instanceof TunnelInput) return setErr(bare(e.message)); // zadání, které spočítat nejde – věta pro uživatele", reason: "moc rychlý proud, uzavřený kanál, díl bez držení – špatný vstup uživatele; jiné chyby hlásí model.couple" },
  { file: "channel-panel.tsx", snippet: "if (e instanceof TunnelInput) return setErr(bare(e.message)); // zadání, které spočítat nejde – věta pro uživatele", reason: "chybí výstup, moc rychlý vzduch – špatný vstup uživatele; jiné chyby hlásí model.channel" },
  { file: "heat-panel.tsx", snippet: "setErr(bare(e.message)); // zadání, které si odporuje", reason: "stejná plocha zadaná dvakrát – špatný vstup uživatele; jiné chyby hlásí model.heat" },
  { file: "drawing-workspace.tsx", snippet: "flash((e as Error).message); // zarovnání: jiný výběr", reason: "zarovnání vybraných kót: opačné strany, jiný směr nebo překryv – hláška vede k jinému výběru" },
  { file: "w28razitko/title-designer.tsx", snippet: "setErr((e as Error).message);", reason: "políčko mimo meze razítka – špatný vstup uživatele, nic se nezmění" },
  { file: "w27vykres/dim-look-win.tsx", snippet: "setErr((e as Error).message)", reason: "hodnota mimo meze nebo cizí soubor stylu – špatný vstup uživatele, nic se nezmění" },
  // schránka: odmítnutí kopírování je oprávnění prohlížeče, ne chyba MCADu
  { file: "*", snippet: "Kopírování se nezdařilo", reason: "schránka – oprávnění prohlížeče" },
  // kontrola vstupu: hláška vede uživatele k opravě zadání, není to chyba programu
  { file: "w26rodina/dim-value.tsx", snippet: "return setErr((e as Error).message)", reason: "kontrola zadaného rozměru – rozměr v modelu nejde změnit na tuto hodnotu" },
  { file: "ask-dialog.tsx", snippet: "Zadejte číslo nebo výraz", reason: "kontrola zadaného čísla" },
  { file: "dir-vec-field.tsx", snippet: "setErr(e instanceof Error ? e.message : String(e))", reason: "kontrola zadaného směru" },
  { file: "entity-multi-pick.tsx", snippet: "setRuleErr((e as Error).message)", reason: "kontrola zadaného pravidla výběru" },
  { file: "w28trubky/tube-form.tsx", snippet: "setErr((e as Error).message)", reason: "nečitelný řádek tabulky ohybů při psaní – totéž zadání textem (trubka ohýbaná … lra) hlásí běh příkazu" },
  { file: "w27rozvin/shape-form.tsx", snippet: "setMsg({ ok: !bad.length", reason: "výstupy rozvinu jsou textový běh (rozvin export …) – hlásí běh sám" },
  // už hlášené jinou cestou (kola 2 a 3)
  { file: "cad-app.tsx", snippet: "} else flash((e as Error).message);", reason: "pád stavby hlásí guiBuildFailed v témže catch" },
  { file: "cad-app.tsx", snippet: "Soubor {0} se nepodařilo otevřít", reason: "import hlásí reportGuiAction o řádek výš" },
];

/** syntetický běh místa pro `AutoReporter.observe` (jeden ✗ na řádku 1, bez dokumentů a názvů) */
export function guiErrorRun(id: GuiSiteId, lang: RunReport["lang"], ms = 0): { report: RunReport; script: string } {
  const site: GuiErrorSite = GUI_ERROR_SITES[id];
  const code = GUI_AREA_CODE[site.area];
  const entry: Entry = { line: 1, level: "error", code, text: code };
  return {
    script: site.line,
    report: {
      v: 1,
      ok: false,
      strict: false,
      ms,
      lang,
      counts: { lines: 1, ops: 1, ok: 0, notes: 0, warnings: 0, errors: 1 },
      entries: [entry],
      docs: [],
      files: [],
      timing: [],
      peakMB: 0,
      protocol: "",
    },
  };
}

/** zrušení uživatelem (Zrušit, Esc, přerušený výpočet) se nehlásí */
export function isUserCancel(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const name = String((e as { name?: unknown }).name ?? "");
  const ctor = String((e as { constructor?: { name?: unknown } }).constructor?.name ?? "");
  return /^(?:AbortError|CadCancelled|RunCancelled|DraftImportCancelled|MotionSuperseded)$/.test(name) || /^(?:CadCancelled|RunCancelled|DraftImportCancelled|MotionSuperseded)$/.test(ctor);
}
