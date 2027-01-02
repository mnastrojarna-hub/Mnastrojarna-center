/** ZV28-03: průběh výpočtu jádra v okně – měří se od prvního hlášení, čte ho řádek průběhu i `window.mcad.progress()`. */
import { cad, type CadProgress } from "@/cad/client";
import { onOpenProgress, openProgress } from "@/cad/w26vykon/open-progress";
import { progressLabel } from "@/cad/w28vazba/label";
import { beginOp, type OpHandle } from "@/cad/w27oznameni/ops";
import { tr } from "@/cad/i18n";
import { WorkMeter, type WorkState } from "@/cad/w28vazba/prubeh";

const meter = new WorkMeter();
let started = 0;

/** co se právě počítá: otevírání velkého souboru, jinak jádro */
export const kernelNow = (): CadProgress | null => openProgress() ?? cad.progress();

function feed(): void {
  const p = kernelNow();
  if (!p) return meter.end();
  const now = Date.now();
  if (p.startedAt !== started || !meter.running) {
    started = p.startedAt;
    meter.start(p.op, p.startedAt, progressLabel(p));
  }
  if (p.phase === "start") return;
  meter.step({ op: `${p.op}${p.type === "asm" || p.op === "drawing" || p.op === "stepSplit" ? `:${p.type ?? ""}` : ""}`, index: p.index, total: p.total, name: p.name, ...(p.phase === "mesh" ? { phase: "mesh" } : {}) }, now, progressLabel(p));
}
cad.onProgress(feed);
onOpenProgress(feed);

// část programu se bez internetu nestáhne (scripts/opakuj-casti.mjs čeká na spojení): řekne se to, příkaz pak pokračuje sám
let offline: OpHandle | null = null;
let waits = 0;
if (typeof window !== "undefined") window.addEventListener("mcad-bez-site", (e) => {
  waits = Math.max(0, waits + ((e as CustomEvent<boolean>).detail ? 1 : -1));
  if (waits) offline ??= beginOp({ title: tr("Čekám na internet"), text: tr("Potřebná část programu ještě není stažená. Po připojení se pokračuje samo, práce se neztratí."), attrs: { "data-bez-site": "1" } });
  else {
    offline?.remove();
    offline = null;
  }
});

/** naměřený průběh nynějšího výpočtu; null = nic neběží */
export function windowWork(now = Date.now()): WorkState | null {
  feed();
  return meter.state(now);
}
