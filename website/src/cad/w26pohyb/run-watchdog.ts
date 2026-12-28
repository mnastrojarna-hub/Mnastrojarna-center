/**
 * Vlna 26 N22-13: hlídač pádu. Proces zabitý systémem (137 – paměť, limit hostitele) už nic neodešle a hlášení čekalo na další
 * volání `mncad`, které často nepřišlo. Hlídač je malý samostatný proces (jen `node -e`, bez jádra a knihoven MNCADu): sleduje PID
 * běhu, a když zmizí a záznam běhu ve složce zůstal, spustí `mncad` s vnitřním příkazem `KILLED_CMD`, který záznam zařadí a odešle
 * stejnou frontou (run.killed – poslední řádek, fáze, paměť, čas). Po řádném konci běhu hlídač tiše skončí.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { noteBug } from "../w28hlaseni/quiet";

export const KILLED_CMD = "__beh-ukoncen";

/** kód hlídače: argumenty [pid, vstup CLI, výstupní složka, perioda ms] */
const CODE = `
const cp=require("node:child_process");
const [pid,entry,out,ms]=[Number(process.argv[1]),process.argv[2],process.argv[3],Number(process.argv[4])];
const alive=()=>{try{process.kill(pid,0);return true}catch(e){return e.code==="EPERM"}};
const t=setInterval(()=>{ if(alive()) return; clearInterval(t);
  const c=cp.spawn(process.execPath,[entry,${JSON.stringify(KILLED_CMD)},"--out",out],{stdio:"ignore",env:process.env});
  c.on("error",()=>process.exit(0)); c.on("exit",()=>process.exit(0)); },ms);
process.on("SIGTERM",()=>process.exit(0));
`;

/**
 * Spustí hlídače běhu tohoto procesu; vrací jeho ukončení (řádný konec běhu). `MNCAD_NO_WATCHDOG=1` ho vypne;
 * vypnuté hlášení respektuje příkaz, který spouští. Selhání spuštění běh nijak neovlivní.
 */
export function startWatchdog(o: { entry: string; out: string; env: Record<string, string | undefined>; everyMs?: number }): () => void {
  if (o.env.MNCAD_NO_WATCHDOG === "1" || !/\.mjs$/.test(o.entry)) return () => {}; // jen hotový svazek CLI (ne zdroje v testech)
  try {
    const entry = o.entry.startsWith("file:") ? fileURLToPath(o.entry) : o.entry;
    const c = spawn(process.execPath, ["-e", CODE, String(process.pid), entry, o.out, String(o.everyMs ?? 1500)], {
      detached: true, // přežije konec skupiny procesů běhu
      stdio: "ignore",
      env: { ...(o.env as NodeJS.ProcessEnv), NODE_OPTIONS: (o.env.NODE_OPTIONS ?? "").replace(/--max-old-space-size=\d+/g, "").trim() },
    });
    c.on("error", () => {});
    c.unref();
    return () => {
      try {
        c.kill("SIGTERM");
      } catch (bug0) {
        noteBug(bug0, "run-watchdog.startWatchdog");
        /* už skončil */
      }
    };
  } catch {
    return () => {};
  }
}
