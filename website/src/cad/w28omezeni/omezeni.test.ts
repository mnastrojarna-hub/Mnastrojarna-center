/**
 * SO28: omezený odkaz proti skutečnému úložišti (store.php v `php -S`) a skutečnému jádru – obsah bez postupu tvorby, práva
 * držená úložištěm a podepsaná majitelem, brána nad výstupy v textu (stejný engine má konzole, CLI i agent).
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { createShareLink, deriveShareCode, openShareLink, parseShareInput, resetShareProbe } from "../share";
import type { CadDoc } from "../types";
import { kernel } from "../w25mat/kernel-harness";
import { limitFor } from "./freeze-env";
import { allowed, gateInfo, refreshGate, setGate } from "./gate";
import { fetchRights, newOwnerKey, readRecord, signRights, storeRights } from "./rights";
import { changeRights, findSent, sentLinks, setSentStore } from "./sent-links";

const PHP = process.env.MN_SHARE_PHP || "php";
const PHP_OK = spawnSync(PHP, ["-v"], { stdio: "ignore" }).status === 0;
const T = 120_000;
let proc: ChildProcess;
let root = "";
let base = "";
let origin = "";
let sent: string | null = null;

const SKRIPT = ['nový díl "Tajný držák"', "proměnná sila = 12", "kvádr 60 40 12", "díra 8 skrz v 10 10", "zaoblit 1 >Z"].join("\n");

async function run(text: string, ws = new MemoryWorkspace()) {
  const files = memoryFileSink();
  const host: EngineHost = { kernel: await kernel(), files, inputs: memoryFileSource({}), share: { base: `${origin}/cad`, store: base }, now: () => Date.now() };
  const r = await runScript(ws, text, host);
  return { r, ws, files: [...files.files.keys()], errors: r.entries.filter((e) => e.level === "error") };
}
const open = (url: string, limited = true) => openShareLink(parseShareInput(url)!, undefined, { store: base, limited });

describe.skipIf(!PHP_OK)("SO28: omezený odkaz", () => {
  let doc: CadDoc;
  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "mn-omezeni-"));
    const www = path.join(root, "www");
    fs.cpSync(path.resolve(__dirname, "../../../public/cad/share"), path.join(www, "cad/share"), { recursive: true });
    const port = await new Promise<number>((ok) => {
      const s = net.createServer().listen(0, "127.0.0.1", () => {
        const p = (s.address() as net.AddressInfo).port;
        s.close(() => ok(p));
      });
    });
    proc = spawn(PHP, ["-S", `127.0.0.1:${port}`, "-t", www], { stdio: "ignore" });
    origin = `http://127.0.0.1:${port}`;
    base = `${origin}/cad/share/`;
    for (let i = 0; i < 100 && !(await fetch(`${base}?ping`).then((r) => r.ok, () => false)); i++) await new Promise((ok) => setTimeout(ok, 50));
    setSentStore({ read: () => sent, write: (s) => void (sent = s) });
    const a = await run(`${SKRIPT}\nvýkres A3`);
    expect(a.errors.map((e) => e.text)).toEqual([]);
    doc = a.ws.present();
  }, T);
  afterAll(() => {
    proc?.kill();
    fs.rmSync(root, { recursive: true, force: true });
    setSentStore(null);
  });
  afterEach(() => setGate(null));

  const share = async (d: CadDoc, rights: Parameters<typeof limitFor>[2]) => {
    const env = { kernel: await kernel(), ws: new MemoryWorkspace() };
    return createShareLink(d, { days: 5, from: "Vít", store: base, base: `${origin}/cad`, ...limitFor(env, d, rights) });
  };

  it("04: odkaz nese výsledný tvar a obraz listu, ne postup tvorby", async () => {
    const r = await share({ ...doc, job: { id: "tajna-zakazka" } as unknown as CadDoc["job"] }, []);
    const o = await open(r.url);
    if (!o.ok) throw new Error(o.reason);
    expect(o.payload.v).toBe(2);
    expect(o.payload.doc.features).toHaveLength(1);
    expect(o.payload.doc.features[0]).toMatchObject({ type: "import", format: "brep" });
    const text = JSON.stringify(o.payload);
    for (const w of ["sketch", "fillet", "sila", "tajna-zakazka", "drawings", "variables", "bindings", "priv"]) expect(text.includes(w), w).toBe(false);
    expect(o.payload.lim!.sheets).toHaveLength(1);
    expect(o.payload.lim!.sheets![0].svg).toMatch(/^<svg /);
    // tvar je stejný jako originál
    const k = await kernel();
    const [v0, v1] = [(await k.build(doc)).metrics!.volume, (await k.build(o.payload.doc)).metrics!.volume];
    expect(Math.abs(v0 - v1) / v0).toBeLessThan(1e-6);
  }, T);

  it("04: sestava jde bez vazeb a zdrojů dílů", async () => {
    const a = await run([SKRIPT, 'nová sestava "Sestava"', 'vložit "Tajný držák" v 0 0 0', 'vložit "Tajný držák" v 0 0 40'].join("\n"));
    expect(a.errors.map((e) => e.text)).toEqual([]);
    const src = a.ws.present();
    const o = await open((await share(src, [])).url);
    if (!o.ok) throw new Error(o.reason);
    const d = o.payload.doc;
    expect(d.components!.map((c) => c.placement)).toEqual(src.components!.map((c) => c.placement));
    for (const c of d.components!) expect(c.source.kind === "part" && c.source.doc.features.map((f) => f.type)).toEqual(["import"]);
    expect(d.mates).toBeUndefined();
  }, T);

  it("starší verze stránky omezený odkaz neotevře a dlouhý odkaz ani staré úložiště ho nevytvoří", async () => {
    const r = await share(doc, []);
    expect(await open(r.url, false)).toMatchObject({ ok: false, reason: "restricted" });
    // hlavička obsahu, kterou verze před SO28 neznají (uměly jen 0x01 a 0x02)
    const { id } = await deriveShareCode(r.code!);
    const raw = new Uint8Array(await (await fetch(`${base}?id=${id}`)).arrayBuffer());
    expect([...raw.subarray(0, 4)]).toEqual([0x4d, 0x4e, 0x51, 0x03]);
    const lim = limitFor({ kernel: await kernel(), ws: new MemoryWorkspace() }, doc, []);
    await expect(createShareLink(doc, { days: 5, mode: "link", store: base, ...lim })).rejects.toThrow(/Omezený odkaz/);
    await expect(createShareLink(doc, { days: 5, store: null, ...lim })).rejects.toThrow(/Omezený odkaz/);
    resetShareProbe();
  }, T);

  it("všechna práva = obyčejný odkaz beze změny tvaru", async () => {
    const r = await share(doc, ["save", "export", "print", "share", "edit"]);
    const o = await open(r.url, false);
    expect(o.ok && o.payload.v === 1 && !o.limit && o.payload.doc.features.length).toBe(doc.features.length);
  }, T);

  it("01: text po otevření omezeného odkazu nic nepustí ven, měřit a mazat na zkoušku jde", async () => {
    const r = await share(doc, []);
    const ways = ["uložit", "uložit base64", "uložit odkaz", "export step", "export stl base64", "export brep odkaz", "export mcad", "výkres export pdf", "výkres export dxf base64", "sdílet", "sdílet odkazem", "uložit skript", "předat"];
    const a = await run([`otevřít "${r.url}"`, "měřit těleso", ...ways].join("\n"));
    expect(gateInfo()).toMatchObject({ rights: [], from: "Vít" });
    expect(a.files).toEqual([]);
    const text = a.r.entries.map((e) => `${e.text} ${e.detail ?? ""}`).join("\n") + a.r.console;
    expect(text).not.toMatch(/BASE64 "|#s=|CASCADE|ISO-10303/);
    // stejné odmítnutí se v protokolu neopakuje – stačí, že zaznělo každé právo a nic jiného než odmítnutí výstup nezastavilo
    for (const w of ["uložit kopii", "export souborů", "tisk a PDF", "sdílet dál"]) expect(a.errors.some((e) => e.code === "share.restricted" && e.text.includes(w)), w).toBe(true);
    expect(a.errors.every((e) => e.code === "share.restricted")).toBe(true);
    expect(a.errors.find((e) => e.code === "share.restricted")!.text).toMatch(/Povolit to může odesílatel Vít/);
    expect(a.r.entries.some((e) => e.level === "measure" && e.line === 2)).toBe(true);
    // zkusmo změnit jde
    const b = await run('díra 6 skrz v 40 20\nstav', a.ws);
    expect(b.errors.map((e) => e.text)).toEqual([]);
    // překopírování do vlastního dílu bránu neobejde
    const c = await run('nová sestava "Moje"\nvložit "Tajný držák"\nuložit "moje"', a.ws);
    expect(c.files).toEqual([]);
  }, T);

  it("02: každé právo zvlášť", async () => {
    for (const [right, yes, no] of [["save", "uložit", "export step"], ["export", "export step", "uložit"]] as const) {
      const r = await share(doc, [right]);
      const a = await run(`otevřít "${r.url}"\n${yes}\n${no}`);
      expect(a.files.length, right).toBe(1);
      expect(a.errors.map((e) => e.code), right).toEqual(["share.restricted"]);
      setGate(null);
    }
  }, T);

  it("03: majitel přidá a odebere právo, příjemce ho dostane bez nového odkazu; bez odpovědi úložiště zůstane omezený", async () => {
    const r = await share(doc, []);
    await run(`otevřít "${r.url}"`);
    expect(allowed("export")).toBe(false);
    const gate = gateInfo();
    setGate(null);
    const c = await run(`odkaz práva ${r.code} export`);
    expect(c.errors.map((e) => e.text)).toEqual([]);
    setGate(gate);
    await refreshGate();
    expect([allowed("export"), allowed("save")]).toEqual([true, false]);
    // výpadek: jeden ztracený dotaz nic, druhý vrátí „jen prohlížení“
    setGate({ ...gateInfo()!, ask: { ...(gateInfo()!.ask as { id: string; pub: string }), store: "http://127.0.0.1:9/" } });
    await refreshGate();
    expect(allowed("export")).toBe(true);
    await refreshGate();
    expect(gateInfo()).toMatchObject({ rights: [], silent: true });
    setGate(null);
    await changeRights(findSent(r.code)!, []);
    const o = await open(r.url);
    expect(o.ok && o.limit!.rights).toEqual([]);
    // postup tvorby v odkazu není, úpravy tedy dodatečně přidat nejde
    await expect(changeRights(findSent(r.code)!, ["edit"])).rejects.toThrow(/nenese postup tvorby/);
  }, T);

  it("práva nejde podvrhnout: cizí token, cizí podpis ani starší záznam", async () => {
    const r = await share(doc, []);
    const l = findSent(r.code)!;
    const o = await open(r.url);
    if (!o.ok) throw new Error(o.reason);
    const { id, pub } = o.limit!;
    const post = (rec: string, del: string) => fetch(`${base}?rights=${id}`, { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Delete-Token": del }, body: rec }).then((x) => x.status);
    const mine = await signRights(id, ["save"], l.priv!, Date.now() + 5);
    expect(await post(mine, "A".repeat(24))).toBe(403);
    expect(await post("nesmysl", l.del)).toBe(400);
    // kdyby podpis někdo vyrobil svým klíčem (i samo úložiště), příjemce ho nevezme
    const fake = await signRights(id, ["save", "export"], (await newOwnerKey()).priv, Date.now() + 10);
    expect(await post(fake, l.del)).toBe(200);
    expect((await fetchRights(base, id, pub)).rights).toEqual([]);
    expect(await post(mine, l.del)).toBe(409);
    // podpis platí jen pro svůj odkaz
    expect(await readRecord("1".repeat(11), mine, pub)).toBeNull();
    expect(await readRecord(id, mine, pub)).toEqual(["save"]);
    expect(await readRecord(id, mine.replace(".1.", ".3."), pub)).toBeNull();
  }, T);

  it("zneplatněný odkaz práva ztratí a z majitelova seznamu zmizí", async () => {
    const r = await share(doc, ["save"]);
    const l = findSent(r.code)!;
    const { revokeSent } = await import("./sent-links");
    await revokeSent(l);
    expect(sentLinks().some((x) => x.id === l.id)).toBe(false);
    await expect(storeRights(base, { ...l, priv: l.priv! }, [])).rejects.toThrow(/už neplatí/);
  }, T);

  it("05: slova cs / en / de", () => {
    const cmd = (t: string) => {
      const p = parseAgentText(t);
      expect(p.errors.map((e) => e.message), t).toEqual([]);
      return (p.ops[0] as { cmd: Record<string, unknown> }).cmd;
    };
    for (const t of ["sdílet jen prohlížení", "share view only", "freigeben nur ansehen"]) expect(cmd(t)).toMatchObject({ kind: "share", rights: [] });
    expect(cmd('sdílet smí uložit, tisk dní 5 od "Vít"')).toMatchObject({ rights: ["save", "print"], days: 5, from: "Vít" });
    expect(cmd("share allow save,export")).toMatchObject({ rights: ["save", "export"] });
    expect(cmd("odkaz práva")).toEqual({ kind: "link", perm: {} });
    expect(cmd("odkaz práva Ab3kZ9xQ2m uložit a export")).toMatchObject({ perm: { target: "Ab3kZ9xQ2m", rights: ["save", "export"] } });
    expect(cmd("link rights none")).toMatchObject({ perm: { rights: [] } });
    expect(cmd("link rechte alles")).toMatchObject({ perm: { rights: ["save", "export", "print", "share"] } });
    expect(parseAgentText("odkaz práva Ab3kZ9xQ2m blbost").errors).toHaveLength(1);
    // dosavadní výběr projektu se nezměnil
    expect(cmd("sdílet jen výkresy")).toMatchObject({ pick: expect.anything() });
  });
});
