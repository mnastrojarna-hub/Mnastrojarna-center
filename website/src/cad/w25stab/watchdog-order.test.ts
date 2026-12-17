/**
 * Vlna 25 kolo 14 (stab, bod 4): `cli/watchdog.test` „pád vlákna (výjimka) → run.crash“ jednou pod plnou zátěží padl
 * (`line: null` místo 7). Příčina: událost `error` vlákna přichází jiným kanálem než zprávy `parentPort` a občas DŘÍV než
 * zprávy poslané těsně před výjimkou (op-start L7) – změřeno samostatným skriptem 9 z 300 pádů; `exit` přichází až po
 * doručení všech zpráv. Hlídač teď pád jen zapamatuje a uzavře na `exit`.
 *
 * Pod zátěží (6 vláken se smyčkou) bylo chybné pořadí 41–92 z 300–600 pádů (S/w25/out14/tools/wd/order*.mjs). Test proto
 * opakuje pád 150× souběžně s vlákny zátěže ve stejném procesu (stará cesta tu padá) a každý pád musí ukázat rozpracovaný
 * řádek 7, kód run.crash, text výjimky a kód ukončení 4.
 */
import fs from "node:fs";
import { Worker } from "node:worker_threads";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RunReport } from "../engine/protocol-types";
import type { JobRequest } from "../cli/job";
import { exitCodeFor, JobThread, type Outcome } from "../cli/watchdog";

const FAKE = `
import { parentPort } from "node:worker_threads";
const mem = { heapMB: 100, jsMB: 10, rssMB: 200 };
parentPort.postMessage({ t: "ready", ms: 1, mem });
parentPort.on("message", (m) => {
  if (m.t === "close") return parentPort.close();
  if (m.t !== "run") return;
  parentPort.postMessage({ t: "op-start", id: m.id, line: 3, op: "feature:box" });
  parentPort.postMessage({ t: "op-end", id: m.id, line: 3, op: "feature:box", ms: 5, entries: [], files: [], mem });
  parentPort.postMessage({ t: "op-start", id: m.id, line: 7, op: "clash" });
  throw new Error("boom");
});
`;

let dir: string;
let entry: string;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-wdo-"));
  entry = path.join(dir, "fake-crash.mjs");
  fs.writeFileSync(entry, FAKE);
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const req = (): JobRequest => ({
  script: "a\nb\nc\nd\ne\nf\ng\n",
  lang: "cs",
  strict: false,
  open: [],
  formats: "auto",
  allDocs: false,
  noOutputOnError: false,
  share: false,
  inputs: { kind: "memory", files: {} },
  out: { kind: "memory" },
  saveSession: false,
});

describe("hlídač: pád vlákna po zprávách – pořadí událostí (kolo 14)", () => {
  it("150× pád uprostřed operace: vždy run.crash na rozpracovaném řádku 7 s textem výjimky", async () => {
    const lines: (number | null)[] = [];
    const burn = Array.from(
      { length: Math.max(2, os.cpus().length) },
      () =>
        new Worker("let x=0; for(;;){ x = Math.sqrt(x + Math.random()); }", {
          eval: true,
        }),
    );
    try {
      for (let k = 0; k < 150; k++) {
        const t = new JobThread({
          entry: pathToFileURL(entry).href,
          init: { lang: "cs", version: "test", fontsDir: null },
          maxMemMB: 0,
          rssGuard: false,
        });
        const o: Outcome = await t.run(req(), {
          deadline: null,
          timeoutSec: 0,
          lang: "cs",
        });
        expect(o.kind).toBe("crash");
        const last = (o as { report: RunReport }).report.entries.at(-1)!;
        lines.push(last.line);
        expect(last).toMatchObject({ code: "run.crash" });
        expect(last.text).toMatch(/boom/);
        expect(exitCodeFor(o)).toBe(4);
      }
    } finally {
      await Promise.all(burn.map((w) => w.terminate()));
    }
    expect(
      lines.filter((l) => l !== 7),
      "pády bez rozpracovaného řádku 7",
    ).toEqual([]);
  }, 120_000);
});
