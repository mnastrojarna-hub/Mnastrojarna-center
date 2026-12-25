/**
 * Automatické hlášení z klikání v GUI (vlna 25, kolo 2, zbytek HL-1): formuláře prvků, pás karet, úpravy ve stromu.
 *
 * Konzole, CLI, serve a window.mncad hlásí po běhu skriptu (auto-report.ts `candidatesFromRun`). Klikání v GUI skript nemá –
 * jeho výsledkem je stavba dokumentu (`cad.build`). Tento modul z výsledku stavby sestaví „běh“ ve tvaru RunReport, jen
 * s NOVÝMI ✗ / ⚠ prvků (selhání, které v dokumentu dřív nebylo), a předá ho témuž zpravodaji (`path=gui`). Stejné jádro
 * = stejné maskování, otisk, fronta, vypnutí a limit.
 *
 *  * Příkaz v hlášení: `prvek <typ> klíč=číslo …` (w25a15/gui-report.ts guiOperation – typ prvku z registru a jen čísla
 *    a slova z pevného slovníku, ne název prvku, dílu, skici ani soubor); text hlášky = šablona kódu s důvodem
 *    jádra bez názvů prvků a dokumentu (vlna 26, Q26-05).
 *  * Prvek, jehož otisk (prvek + předchůdci) zná paměť běhů enginu (`known`, w25a15 GuiReportMemory), hlásí běh sám.
 *  * Stav modelu: plochy, tělesa, volné plochy, platnost, počty prvků ok/warn/err – bez názvů.
 *  * Neopakuje se: v relaci stránky jednou na (dokument, prvek, kód); co hlásí běh konzole / API, se tu znovu nehlásí
 *    (volající přeskočí stavbu během skriptu).
 */
import type { BuildResult, CadDoc } from "./types";
import { featureCounts } from "./feature-levels";
import { codeEntry, featureWarnCode } from "./engine/codes";
import type { Entry, RunReport } from "./engine/protocol-types";
import { getLang } from "./i18n";
import { featureSigs, guiOperation } from "./w25a15/gui-report";
import { featureMissingInput } from "./w25gui216/missing-input"; // kolo 16 GUI16-08: chybějící výběr uživatele není chyba MNCADu

export type GuiBuildReport = { report: RunReport; script: string };

/**
 * Nové ✗ / ⚠ prvků ze stavby dokumentu `d` jako běh pro zpravodaj; `seen` = klíče už nahlášených selhání relace (doplní se).
 * Vrací null, když není nic nového.
 */
export function guiBuildReport(
  d: CadDoc,
  res: Pick<BuildResult, "status" | "metrics"> & { ms?: number },
  seen: Set<string>,
  docKey = d.name,
  known?: ReadonlySet<string>,
): GuiBuildReport | null {
  const feats = new Map(d.features.map((f) => [f.id, f] as const));
  const sigs = known?.size ? featureSigs(d) : null;
  const entries: Entry[] = [];
  const lines: string[] = [];
  const now = new Set<string>();
  // názvy dokumentu a prvků (nejdelší první; kratší než 3 znaky se nenahrazují – rozbily by běžná slova hlášky)
  const names = [...new Set([d.name, ...d.features.map((f) => f.name)].map((n) => (n ?? "").trim()).filter((n) => n.length >= 3))].sort((a, b) => b.length - a.length);
  const withoutNames = (t: string) => names.reduce((acc, n) => acc.split(n).join("<name>"), t).trim();
  for (const st of res.status) {
    if (st.ok !== false && !st.warning) continue;
    if (st.suppressed) continue;
    const sig = sigs?.get(st.id);
    if (sig && known?.has(sig)) continue; // prvek z běhu konzole / API – hlásí ho běh
    const fm = feats.get(st.id);
    if (st.ok === false && fm && featureMissingInput(fm)) continue; // GUI16-08: rozepsaný prvek bez výběru (OK je zablokované)
    const code = st.ok === false ? "feature.failed" : featureWarnCode(st);
    const key = `${docKey}\u0000${st.id}\u0000${code}`;
    now.add(key);
    if (seen.has(key)) continue;
    seen.add(key);
    const f = feats.get(st.id);
    lines.push(f ? guiOperation(f) : "prvek ?");
    // vlna 26 (Q26-05): důvod selhání / varování jádra do hlášení jde (dřív „prvek „*“ se nepostavil: *“ – závadu nešlo
    // dohledat); název prvku se neposílá a názvy prvků a dokumentu uvnitř důvodu se nahradí „<name>“. Tajemství a kontakty
    // maskuje zpravodaj (auto-report.ts maskCommand) jako u textového běhu.
    entries.push({ ...codeEntry(code, { args: ["*", withoutNames((st.ok === false ? st.error : st.warning) ?? "") || "*"] }), line: lines.length });
  }
  // vyřešené selhání se smí ohlásit znovu, až se objeví znovu (oprava a nové rozbití = nová událost)
  for (const k of [...seen]) if (k.startsWith(`${docKey}\u0000`) && !now.has(k)) seen.delete(k);
  if (!entries.length) return null;
  const m = res.metrics;
  const errors = entries.filter((e) => e.level === "error").length;
  const report: RunReport = {
    v: 1,
    ok: errors === 0,
    strict: false,
    ms: res.ms ?? 0,
    lang: getLang(),
    counts: { lines: lines.length, ops: lines.length, ok: 0, notes: 0, warnings: entries.length - errors, errors },
    entries,
    docs: [
      {
        ref: "a",
        name: "-",
        kind: "part",
        main: true,
        features: featureCounts(res.status),
        ...(m ? { faces: m.faces, ...(m.solids !== undefined ? { solids: m.solids } : {}), ...(m.free ? { free: m.free } : {}), valid: m.valid ?? null } : {}),
      },
    ],
    files: [],
    timing: [],
    peakMB: 0,
    protocol: "",
  };
  return { report, script: lines.join("\n") };
}
