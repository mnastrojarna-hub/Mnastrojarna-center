// Zavede se do měřeného běhu CLI (`node --import`): při konci zapíše špičku paměti procesu [MB] a strojový čas [s].
import fs from "node:fs";
import { isMainThread } from "node:worker_threads";
/** `maxRSS` z getrusage dědí na Linuxu špičku procesu, který běh spustil (vitest) – proto VmHWM */
const peak = () => {
  try {
    return Number(/VmHWM:\s*(\d+)/.exec(fs.readFileSync("/proc/self/status", "utf8"))[1]);
  } catch {
    return process.resourceUsage().maxRSS;
  }
};
if (isMainThread && process.env.MERITKA_VYSTUP)
  process.on("exit", () => {
    const u = process.resourceUsage();
    fs.appendFileSync(process.env.MERITKA_VYSTUP, `${JSON.stringify({ mb: Math.round(peak() / 1024), s: +((u.userCPUTime + u.systemCPUTime) / 1e6).toFixed(1) })}\n`);
  });
