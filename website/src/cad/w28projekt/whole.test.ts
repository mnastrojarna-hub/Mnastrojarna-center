/**
 * Celá hierarchie jedním příkazem (KT28-19): výkresy dílů a podsestav nakreslené až po vložení jdou do odkazu i do ZIPu a počty
 * dílů, podsestav a listů souhlasí po otevření odkazu i v archivu. Skutečné jádro, místní `php -S`, nic ven.
 */
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { readZip } from "../formats/zip";
import { openShareLink, parseShareInput } from "../share";
import { engine } from "../w25replay/fresh-session";
import { routerStore } from "../w25g/router-store";
import { projectCount, wholeProject } from "./whole";

const PHP = spawnSync("php", ["-v"], { stdio: "ignore" }).status === 0;
const E = await engine(false);
let store: Awaited<ReturnType<typeof routerStore>> = null;
beforeAll(async () => {
  if (PHP) store = await routerStore();
}, 60_000);
afterAll(() => store?.stop());

const run = async (ws: MemoryWorkspace, lines: string[], share?: string) => {
  const h = E.host(share ? { share } : {});
  const r = await E.runReport(ws, lines.join("\n"), h);
  return { h, out: E.formatRun(r, { protocol: "full" }), url: r.shares?.at(-1)?.url, errors: r.entries.filter((e) => e.level === "error").map((e) => `${e.line} ${e.text}`) };
};
const doc = (ws: MemoryWorkspace, name: string) => ws.listDocs().find((x) => x.doc.name === name)!.doc;

/** Stroj → Rám (2×) → Buňka → Čep; všechny výkresy vzniknou až po složení sestavy */
async function machine(bare = true): Promise<MemoryWorkspace> {
  const ws = new MemoryWorkspace();
  const a = await run(ws, [
    'nový díl "Deska"', "kvádr 80 50 10", 'nový díl "Čep"', "válec 8 30", 'nový díl "Víko"', "kvádr 30 30 5", ...(bare ? [] : ["výkres A4 pohledy přední,horní,levý"]),
    'nová sestava "Buňka"', 'vložit "Čep" v 0 0 0', 'vložit "Čep" v 40 0 0',
    'nová sestava "Rám"', 'vložit "Deska"', 'vložit "Buňka" v 0 0 10',
    'nová sestava "Stroj"', 'vložit "Rám"', 'vložit "Rám" v 0 200 0', 'vložit "Čep" v 200 0 0', 'vložit "Víko" v 300 0 0', "výkres A3 pohledy přední,horní,levý",
    'záložka "Deska"', "výkres A4 pohledy přední,horní,levý", 'výkres list přidat "List 2"', 'záložka "Čep"', "výkres A4 pohledy přední,horní,levý", 'záložka "Rám"', "výkres A4 pohledy přední,horní,levý", 'záložka "Buňka"', "výkres A4 pohledy přední,horní,levý",
    'záložka "Stroj"',
  ]);
  expect(a.errors).toEqual([]);
  return ws;
}

describe("celý projekt i s výkresy ze záložek", () => {
  it("odkaz přes místní úložiště: po otevření tytéž díly, podsestavy a listy; dokument v záložce beze změny", async (t) => {
    if (!store) return t.skip();
    const ws = await machine();
    const before = doc(ws, "Stroj");
    const n = { parts: 3, subs: 2, sheets: 6, occ: 8 };
    expect(projectCount(before).sheets).toBe(1); // vložené kopie výkresy nemají
    const a = await run(ws, ["sdílet celý projekt úložiště", "odkaz ověřit"], store.base);
    expect(a.errors).toEqual([]);
    expect(a.out).toContain("want=parts:3,subs:2,sheets:6 link=parts:3,subs:2,sheets:6 complete=1");
    expect(a.out).toContain("Bez výkresu: Víko");
    expect(a.out).not.toContain("share.stale");
    expect(a.out).toMatch(/celý projekt: různých dílů 3, podsestav 2, listů výkresů 6/);
    const o = await openShareLink(parseShareInput(a.url!)!, undefined, { store: store.base });
    expect(o.ok && projectCount(o.payload.doc)).toEqual(n);
    expect(JSON.stringify(doc(ws, "Stroj").components)).toBe(JSON.stringify(before.components));
  }, 240_000);

  it("ZIP: tytéž výkresy jako soubory a počty v protokolu", async () => {
    const ws = await machine(false);
    const a = await run(ws, ["export celý projekt formáty pdf,step"]);
    expect(a.errors).toEqual([]);
    expect(a.out).toContain("want=parts:3,subs:2,sheets:7 zip=parts:3,subs:2,sheets:7 complete=1");
    const zip = [...a.h.files.files.values()].find((f) => f.file.name.endsWith(".zip"))!;
    const names = readZip(zip.data.slice().buffer as ArrayBuffer).map((x) => x.name).filter((x) => x.endsWith(".pdf")).sort();
    expect(names.map((x) => x.split("/").pop()!.replace(/[ _]výkres.*/, "")).sort()).toEqual(["Buňka", "Deska", "Rám", "Stroj", "Víko", "Čep"].sort());
  }, 240_000);

  it("výkres k jiné geometrii se nepřipojí a řekne se to; spolu s výběrem `jen` se počítá jen vybrané", async () => {
    const ws = await machine();
    await run(ws, ['záložka "Čep"', "díra 3 skrz v 0 0", 'záložka "Stroj"']);
    const w = wholeProject(doc(ws, "Stroj"), ws);
    expect(w.lost).toEqual(["Čep"]);
    expect(w.attached.sort()).toEqual(["Buňka", "Deska", "Rám"]);
    const a = await run(ws, ["sdílet celý projekt odkazem", 'sdílet celý projekt jen "Deska" odkazem']);
    expect(a.out).toMatch(/⚠ L1,L2 ×2 share\.picked .*nepřipojil.*Čep/);
    expect(a.out).toContain("link=parts:3,subs:2,sheets:5 complete=1");
    expect(a.out).toContain("link=parts:1,subs:2,sheets:2 complete=1");
  }, 240_000);
});
