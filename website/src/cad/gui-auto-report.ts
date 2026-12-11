/**
 * Automatické hlášení z klikání v GUI (vlna 25, kolo 2, zbytek HL-1): formuláře prvků, pás karet, úpravy ve stromu.
 *
 * Konzole, CLI, serve a window.mncad hlásí po běhu skriptu (auto-report.ts `candidatesFromRun`). Klikání v GUI skript nemá –
 * jeho výsledkem je stavba dokumentu (`cad.build`). Tento modul z výsledku stavby sestaví „běh“ ve tvaru RunReport, jen
 * s NOVÝMI ✗ / ⚠ prvků (selhání, které v dokumentu dřív nebylo), a předá ho témuž zpravodaji (`path=gui`). Stejné jádro
 * = stejné maskování, otisk, fronta, vypnutí a limit.
 *
 *  * Příkaz v hlášení: `prvek <typ>` (typ prvku z registru, ne název prvku ani dílu); text hlášky jen šablona kódu.
 *  * Stav modelu: plochy, tělesa, volné plochy, platnost, počty prvků ok/warn/err – bez názvů.
 *  * Neopakuje se: v relaci stránky jednou na (dokument, prvek, kód); co hlásí běh konzole / API, se tu znovu nehlásí
 *    (volající přeskočí stavbu během skriptu).
 */
import type { BuildResult, CadDoc } from "./types";
import { featureCounts } from "./feature-levels";
import { codeEntry, featureWarnCode } from "./engine/codes";
import type { Entry, RunReport } from "./engine/protocol-types";
import { getLang } from "./i18n";

export type GuiBuildReport = { report: RunReport; script: string };

/**
 * Nové ✗ / ⚠ prvků ze stavby dokumentu `d` jako běh pro zpravodaj; `seen` = klíče už nahlášených selhání relace (doplní se).
 * Vrací null, když není nic nového.
 */
export function guiBuildReport(d: CadDoc, res: Pick<BuildResult, "status" | "metrics">, seen: Set<string>, docKey = d.id ?? d.name): GuiBuildReport | null {
  const types = new Map(d.features.map((f) => [f.id, String(f.type ?? "?")]));
  const entries: Entry[] = [];
  const lines: string[] = [];
  const now = new Set<string>();
  for (const st of res.status) {
    if (st.ok !== false && !st.warning) continue;
    const code = st.ok === false ? "feature.failed" : featureWarnCode(st);
    const key = `${docKey}\u0000${st.id}\u0000${code}`;
    now.add(key);
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`prvek ${(types.get(st.id) ?? "?").replace(/[^A-Za-z0-9.]/g, "")}`);
    // text bez názvu prvku a hlášky jádra (může nést název) – zpravodaj stejně posílá jen šablonu kódu
    entries.push({ ...codeEntry(code, { args: ["*", "*"] }), line: lines.length });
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
    ms: 0,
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
