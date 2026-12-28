/**
 * Vlna 25 kolo 16 (stopa hlas, HL16-4): zámek souboru fronty hlášení pro souběžné procesy nad toutéž výstupní složkou
 * (dva agenti, hák Stop + běh, 16× `mncad report` naráz). Kritická sekce je jen načíst → sloučit → zapsat (milisekundy),
 * proto stačí synchronní zámek `<soubor>.lock` (O_EXCL) s krátkým čekáním; zámek mrtvého procesu nebo starší než 10 s
 * se uvolní. Když zámek nejde získat ani po čekání, zapíše se i tak (sloučení zabrání ztrátě aspoň u pozdějšího zápisu)
 * – práce agenta se kvůli hlášení nikdy nezastaví.
 */
import fs from "node:fs";
import { noteBug } from "../w28hlaseni/quiet";

const sleep = (ms: number) => {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    /* bez Atomics.wait: krátké aktivní čekání */
    const t = Date.now() + ms;
    while (Date.now() < t) {
      /* čekat */
    }
  }
};

function stale(lock: string, maxAgeMs: number): boolean {
  try {
    const pid = Number(fs.readFileSync(lock, "utf8").trim());
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
      try {
        process.kill(pid, 0);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ESRCH") return true;
      }
    }
    return Date.now() - fs.statSync(lock).mtimeMs > maxAgeMs;
  } catch (bug0) {
    noteBug(bug0, "file-lock.stale");
    return false;
  }
}

/** spustí `fn` pod zámkem `<file>.lock`; vrací výsledek `fn` */
export function withFileLock<T>(file: string, fn: () => T, o: { timeoutMs?: number; staleMs?: number } = {}): T {
  const lock = `${file}.lock`;
  const until = Date.now() + (o.timeoutMs ?? 4_000);
  let held = false;
  for (let i = 0; ; i++) {
    try {
      const fd = fs.openSync(lock, "wx", 0o600);
      try {
        fs.writeSync(fd, String(process.pid));
      } finally {
        fs.closeSync(fd);
      }
      held = true;
      break;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code !== "EEXIST") break; // složka nejde zapsat – zápis níže selže sám
      if (stale(lock, o.staleMs ?? 10_000)) {
        try {
          fs.rmSync(lock, { force: true });
        } catch (bug0) {
          noteBug(bug0, "file-lock.withFileLock");
          /* jiný proces ho právě uvolnil */
        }
        continue;
      }
      if (Date.now() > until) break;
      sleep(Math.min(25, 2 + i));
    }
  }
  try {
    return fn();
  } finally {
    if (held)
      try {
        fs.rmSync(lock, { force: true });
      } catch (bug0) {
        noteBug(bug0, "file-lock.withFileLock.2");
        /* nic */
      }
  }
}
