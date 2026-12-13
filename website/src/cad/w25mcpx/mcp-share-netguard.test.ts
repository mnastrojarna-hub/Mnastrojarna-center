/**
 * Vlna 25 kolo 12 (mcpx, ver11 bod 5): `mncad mcp` sdílí přes stejnou pojistku úložiště odkazů jako `mncad run` / `serve`.
 * Dřív `NodeMcpEngine` volal `jobInit` bez `guardedShareStore` → `sdílet výkres` přes MCP mířil i v testech na
 * produkční www.mnastrojarna.cz. Pojistka sítě (netguard) v tomto testu: každé spojení mimo 127.0.0.1 = pád testu.
 *
 * Řetěz bez zkratek: skutečný `NodeMcpEngine` spustí vlákno běhu (falešný vstupní modul místo jádra, který jen zapíše své
 * `workerData`), tato inicializace vlákna se pak nainstaluje stejně jako ve vlákně (`installNodeShims`) a zavolá se skutečné
 * `createShareLink` (cesta `sdílet`). Kontrola: dřívější volání `jobInit` bez úložiště pod pojistkou sítě na produkci SÁHNE.
 * Syntetický dokument, žádná zákaznická data.
 */
import dns from "node:dns";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseArgs, UsageError, type McpArgs } from "../cli/args";
import { jobInit, type Io } from "../cli/main";
import { NodeMcpEngine } from "../cli/mcp";
import { installNodeShims, type InstalledShims } from "../cli/node-shims";
import { guardedShareStore } from "../cli/share-guard";
import { emptyDoc } from "../types";
import { mcpJobInit } from "./mcp-init";

/* ───────── pojistka sítě: spojení mimo loopback se zapíše a selže ───────── */
const loop = (h: string | undefined) => !h || h === "localhost" || h === "::1" || /^127\./.test(h);
type Guard = { blocked: string[]; restore(): void };
function netguard(): Guard {
  const blocked: string[] = [];
  const g = globalThis as unknown as { fetch: typeof fetch };
  const of = g.fetch;
  const oc = net.Socket.prototype.connect;
  const ol = dns.lookup;
  g.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
    let h: string | undefined;
    try {
      h = new URL(typeof u === "string" ? u : u instanceof URL ? u.href : u.url).hostname;
    } catch {
      /* relativní adresa = bez spojení */
    }
    if (!loop(h)) {
      blocked.push(`fetch ${h}`);
      throw new TypeError(`NETGUARD fetch ${h}`);
    }
    return of(u, init);
  }) as typeof fetch;
  net.Socket.prototype.connect = function (this: net.Socket, ...a: unknown[]) {
    const o = a[0] as { host?: string; path?: string } | number;
    const h = typeof o === "object" && o ? (o.path ? undefined : o.host) : typeof a[1] === "string" ? a[1] : undefined;
    if (!loop(h)) {
      blocked.push(`connect ${h}`);
      throw new Error(`NETGUARD connect ${h}`);
    }
    return (oc as (...x: unknown[]) => net.Socket).apply(this, a);
  } as typeof net.Socket.prototype.connect;
  (dns as { lookup: unknown }).lookup = function (h: string, ...r: unknown[]) {
    if (!loop(h)) {
      blocked.push(`dns ${h}`);
      const cb = r[r.length - 1];
      const e = Object.assign(new Error(`NETGUARD dns ${h}`), { code: "ENOTFOUND" });
      if (typeof cb === "function") return void process.nextTick(cb as (e: Error) => void, e);
      throw e;
    }
    return (ol as (...x: unknown[]) => unknown).call(dns, h, ...r);
  };
  return {
    blocked,
    restore() {
      g.fetch = of;
      net.Socket.prototype.connect = oc;
      (dns as { lookup: unknown }).lookup = ol;
    },
  };
}

/** falešné vlákno běhu: zapíše `workerData` (inicializaci od MCP) a ukončí se – jádro není potřeba */
const fakeWorker = (dump: string) => `
import { parentPort, workerData } from "node:worker_threads";
import fs from "node:fs";
fs.writeFileSync(${JSON.stringify(dump)}, JSON.stringify(workerData));
parentPort.postMessage({ t: "ready", ms: 1, mem: { heapMB: 1, jsMB: 1, rssMB: 1 } });
parentPort.on("message", (m) => { if (m.t === "close") return parentPort.close(); if (m.t === "run") process.exit(7); });
`;

let dir = "";
let guard: Guard | null = null;
let shims: InstalledShims | null = null;
const prevSelf = process.env.NEXT_PUBLIC_CAD_SHARE_SELF;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcpx-share-"));
});
afterEach(async () => {
  shims?.restore();
  shims = null;
  guard?.restore();
  guard = null;
  if (prevSelf === undefined) delete process.env.NEXT_PUBLIC_CAD_SHARE_SELF;
  else process.env.NEXT_PUBLIC_CAD_SHARE_SELF = prevSelf;
  (await import("../share")).resetShareProbe();
  fs.rmSync(dir, { recursive: true, force: true });
});

const mcpArgs = (extra: string[] = []) => parseArgs(["mcp", "--out", "o", ...extra]) as McpArgs;
const ioFor = (env: Record<string, string | undefined>, entry = "/x/mncad.mjs"): Io => ({ stdout: () => undefined, stderr: () => undefined, readStdin: async () => "", cwd: dir, env, entry });

/** inicializace vlákna, kterou skutečný `NodeMcpEngine` předá vláknu běhu (zachycená falešným vláknem) */
async function engineInit(env: Record<string, string | undefined>, extra: string[] = []): Promise<Record<string, unknown>> {
  const dump = path.join(dir, "workerData.json");
  const entry = path.join(dir, "fake-job.mjs");
  fs.writeFileSync(entry, fakeWorker(dump));
  const eng = new NodeMcpEngine(ioFor(env, pathToFileURL(entry).href), { ...mcpArgs(extra), timeout: 20 });
  try {
    await eng.exec("sdílet výkres", { strict: false, formats: "none", share: "drawing" });
  } catch {
    /* falešné vlákno skončí bez výsledku – zajímá nás jen jeho inicializace */
  } finally {
    await eng.close().catch(() => undefined);
  }
  return JSON.parse(fs.readFileSync(dump, "utf8")) as Record<string, unknown>;
}

/** totéž, co vlákno běhu udělá s inicializací před `sdílet` (job.ts → installNodeShims), pak skutečné sdílení */
async function shareWith(init: { origin?: string; shareStore?: string }): Promise<string> {
  guard = netguard();
  shims = installNodeShims({ origin: init.origin, fontsDir: null, version: "test", shareStore: init.shareStore });
  const share = await import("../share");
  share.resetShareProbe();
  const r = await share.createShareLink(emptyDoc("Deska"), { days: 10, view: "drawing" }).catch((e: Error) => ({ mode: "error", url: e.message }));
  return `${r.mode} ${r.url.slice(0, 40)}`;
}

describe("mncad mcp --share-store (shodně s run)", () => {
  it("volba projde parserem, neplatná hodnota = chyba použití; MNCAD_SHARE_STORE = táž volba z prostředí", () => {
    expect(mcpArgs(["--share-store", "http://127.0.0.1:9/cad/share/"]).shareStore).toBe("http://127.0.0.1:9/cad/share/");
    expect(mcpArgs(["--share-store", "off"]).shareStore).toBe("off");
    expect(mcpArgs().shareStore).toBeUndefined();
    expect(() => mcpArgs(["--share-store", "ftp://x"])).toThrow(UsageError);
    expect(guardedShareStore({ MNCAD_SHARE_STORE: "http://127.0.0.1:9/cad/share/" }, undefined)).toBe("http://127.0.0.1:9/cad/share/");
    expect(guardedShareStore({ MNCAD_SHARE_STORE: " " }, undefined)).toBeUndefined();
    expect(guardedShareStore({ VITEST: "1", MNCAD_SHARE_STORE: "off" }, undefined)).toBe("off");
    expect(guardedShareStore({ MNCAD_SHARE_STORE: "http://127.0.0.1:9/" }, "off")).toBe("off"); // volba má přednost
    expect(() => guardedShareStore({ MNCAD_SHARE_STORE: "produkce" }, undefined)).toThrow(UsageError);
  });

  it("inicializace MCP = pojistka CLI: v testu / z checkoutu / v e2e úložiště off, výslovná volba vyhrává", () => {
    for (const env of [{ VITEST: "true" }, { NODE_ENV: "test" }, { MNCAD_E2E: "1" }, { MNCAD_REPORT_CHECKOUT: "1" }]) expect(mcpJobInit(ioFor(env), mcpArgs()).shareStore, JSON.stringify(env)).toBe("off");
    expect(mcpJobInit(ioFor({ VITEST: "true" }), mcpArgs(["--share-store", "http://127.0.0.1:9/cad/share/"])).shareStore).toBe("http://127.0.0.1:9/cad/share/");
    expect(mcpJobInit(ioFor({ VITEST: "true", MNCAD_SHARE_STORE: "http://127.0.0.1:9/cad/share/" }), mcpArgs()).shareStore).toBe("http://127.0.0.1:9/cad/share/");
    expect(mcpJobInit(ioFor({}), mcpArgs()).shareStore).toBeUndefined(); // vydaný balík u uživatele: výchozí úložiště webu
  });
});

describe("netguard: MCP v testovacím prostředí nikdy nesáhne na produkci", () => {
  it("skutečný NodeMcpEngine předá vláknu úložiště off; sdílení s touto inicializací nejde mimo 127.0.0.1", async () => {
    const init = await engineInit({ ...process.env });
    expect(init.shareStore).toBe("off");
    const res = await shareWith(init as { origin?: string; shareStore?: string });
    expect(guard!.blocked).toEqual([]);
    expect(res).toMatch(/^link /); // dlouhý odkaz s daty v adrese (ℹ share.store-off), nic neodešlo
  });

  it("výslovné místní úložiště (--share-store 127.0.0.1) projde pojistkou – spojení jen na loopback", async () => {
    const init = await engineInit({ ...process.env }, ["--share-store", "http://127.0.0.1:9/cad/share/"]);
    expect(init.shareStore).toBe("http://127.0.0.1:9/cad/share/");
    await shareWith(init as { shareStore?: string });
    expect(guard!.blocked).toEqual([]);
  });

  it("kontrola citlivosti: dřívější `jobInit` bez pojistky pod netguard sáhne na www.mnastrojarna.cz", async () => {
    const old = jobInit(ioFor({ ...process.env }), "cs"); // přesně dřívější volání v cli/mcp.ts
    expect(old.shareStore).toBeUndefined();
    await shareWith(old);
    expect(guard!.blocked.some((b) => /mnastrojarna\.cz/.test(b)), guard!.blocked.join(", ")).toBe(true);
  });
});
