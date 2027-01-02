/**
 * Protokol běhu v prohlížeči stejný jako v CLI (vlna E, balík runs): `window.mcad.run(text, { protocol })` a přepínač
 * „Stručný protokol“ konzole Textové příkazy.
 *
 * * `console` (výchozí, beze změny) = dnešní text konzole: řádky ✓ / ✗ podle řádků skriptu a textový stav dokumentu;
 * * `short` = stručný protokol MCAD/1 jako `mcad run` (≤ 2 048 B, gramatika `protocol.ts GRAMMAR`, řádky D všech dokumentů
 *   běhu, Σ) – stejný text jako CLI s `--formats none` kromě `t=`, `slow=` a `mem=` (čas a paměť); přebytek nad rozpočet
 *   označí řádek `… in protocol-full.txt` – v prohlížeči je celý protokol v `protocol: "full"` / `json` (`full`);
 * * `full` = plný protokol (`mcad run --full`);
 * * `json` = `RunReport` jako `mcad run --json` (jeden JSON objekt; v prohlížeči vždy s `full`).
 *
 * Závěr běhu je stejný jako v CLI: engine (`runInto`), pak souhrny dokumentů (`runSummaries` – hlavní dokument, dokumenty
 * běhu, řádky D) a pojistka přísného režimu po závěru (⚠/✗ v přísném úseku = STOP), bez výstupů `--formats`. Soubory, které
 * skript zapsal (`export step`, `výkres export pdf`, `uložit` – v prohlížeči stažení), jsou řádky F a Σ `files=` jako v CLI
 * (i s `check=ok|fail` kontroly STEP; při ✗ v běhu `run=fail`).
 *
 * Volby (`checkRunOptions`) se kontrolují, nikdy tiše: neznámý klíč, protokol, `budget` mimo 1…1 048 576 (jako CLI
 * `--budget`) nebo `budget` / `notes` u protokolu, který je nepoužije → chyba s výčtem. Druhý argument smí být i jen název
 * protokolu (`run(text, "short")`).
 */
import { parseAgentText } from "../agent";
import { getLang, tr } from "../i18n";
import type { EngineHost, FileSink } from "./host";
import { finalizeReport, formatConsole, formatFull, ReportBuilder } from "./protocol";
import type { OutFile, RunReport } from "./protocol-types";
import { runInto, type EngineRunOptions } from "./run";
import { runSummaries } from "./run-summary";
import { withUserNames } from "../w28hlaseni/user-names";
import { attachAgentState, withHeader } from "./agent-state";
import type { Workspace } from "./workspace";
import { readyItems } from "../w28behy/early";
import { breathe } from "../w28rychlost/breathe";
import { checkProtocol, scriptLineCount, type RunApiOptions } from "./run-options";

export * from "./run-options";
export { takeAskedSpot } from "./ops/show-error"; // ZV28-08: místo, které má okno ukázat

/** FileSink, který si pamatuje zapsané soubory (řádky F) – vrací tytéž objekty, takže `check` doplněný po zápisu v nich je */
function recordingSink(inner: FileSink): { sink: FileSink; files: OutFile[] } {
  const files: OutFile[] = [];
  return {
    files,
    sink: {
      async write(f) {
        const out = await inner.write(f);
        // AU28-01: opětovné uložení téhož názvu – v soupisu je poslední obsah, ne otisk prvního uložení
        const at = files.findIndex((x) => x.name === out.name);
        if (at < 0) files.push(out);
        else files[at] = out;
        return out;
      },
    },
  };
}

/** AU28-11: po každé operaci ohlásí, které soubory a odkazy právě vznikly */
function withReady(o: EngineRunOptions, files: readonly OutFile[], rb: ReportBuilder): NonNullable<EngineRunOptions["hooks"]> {
  const told = new Set<OutFile>();
  let seen = 0;
  return {
    ...o.hooks,
    opEnd(...a) {
      o.hooks?.opEnd?.(...a);
      const fresh = files.filter((f) => !told.has(f));
      for (const f of fresh) told.add(f);
      const entries = rb.entries.slice(seen);
      seen = rb.entries.length;
      const items = readyItems(fresh, entries);
      if (items.length) o.onReady!(items, fresh);
    },
  };
}

/**
 * Běh skriptu se závěrem jako v CLI (souhrny dokumentů – řádky D, přísný režim po závěru). Report nese i text konzole
 * (`console`), takže tentýž běh lze vypsat kterýmkoli protokolem (`formatRun`).
 */
export async function runReport(ws: Workspace, text: string, host: EngineHost, o: EngineRunOptions = {}): Promise<RunReport> {
  const rb = new ReportBuilder({ lang: o.lang ?? getLang(), lines: scriptLineCount(text), strict: !!o.strict, ...(host.now ? { now: host.now } : {}) });
  // soubory zapsané skriptem (`export step`, `výkres export pdf`…) → řádky F jako CLI (dřív `files=0` a bez F)
  const rec = recordingSink(host.files);
  const console = await runInto(ws, text, { ...host, files: rec.sink }, rb, o.onReady ? { ...o, hooks: withReady(o, rec.files, rb) } : o);
  let docs: RunReport["docs"] = [];
  // zrušený výpočet (tlačítko Zrušit): dokument zůstal beze změny, nic dalšího se nestaví
  if (!rb.entries.some((e) => e.code === "run.cancelled" || e.code === "run.cancelled-partial")) {
    await breathe();
    docs = (await runSummaries(ws, host.kernel, rb)).docs;
    // pojistka přísného režimu jako CLI (`cli/job.ts strictStop`): ⚠/✗ souhrnů v přísném úseku = STOP
    const hit = rb.stopped ? undefined : rb.strictMode?.hit(rb.entries, null);
    if (hit) rb.stop(hit.line ?? null, hit.code ?? "msg.error");
  }
  // jako CLI (cli/job.ts): soubory běhu s ✗ jsou `run=fail`
  if (rb.count("error") > 0) for (const f of rec.files) f.run = "fail";
  await breathe();
  // hlavička stavu a pět verdiktů (vlna 25 – engine/agent-state.ts): JSON `agent`, text za Σ (formatRun)
  return withUserNames(attachAgentState({ ...rb.finish({ docs, files: rec.files, ops: parseAgentText(text).ops }), console }, ws.present()), ws);
}

/** Text protokolu běhu podle `o.protocol` (viz hlavička modulu). */
export function formatRun(r: RunReport, o: RunApiOptions = {}): string {
  const protocol = checkProtocol(o.protocol);
  // hlavička stavu (vlna 25): za text každého protokolu řádky J, P a ? – JSON ji nese v poli `agent`
  const head = (t: string) => (r.agent ? withHeader(t, r.agent) : t);
  if (protocol === "console") return head(formatConsole(r));
  const short = { ...(o.budget !== undefined ? { budget: o.budget } : {}), ...(o.notes ? { notes: true } : {}) };
  if (protocol === "json") return JSON.stringify(finalizeReport(r, { ...short, full: true }));
  const fin = finalizeReport(r, short);
  return head(protocol === "full" ? formatFull(fin) : fin.protocol);
}
