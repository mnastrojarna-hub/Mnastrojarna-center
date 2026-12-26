/**
 * Vlna 24, kolo 6 (stopa tc1) – VER4-b-2DSH-012, VER4-b-2DSH-017, VER4-b-2DSH-018, REG4-3-1:
 * `odkaz kopírovat | zpráva | whatsapp | e-mail` v CLI / HTTP vypisoval adresu a zprávu jen do konzole prohlížeče
 * (`e.console`), takže stručný i plný protokol a JSON obsahovaly jen ✓ – adresa wa.me / mailto ani text zprávy nikde.
 * Nyní je výsledek tlačítka výpis `= L<n> link "<dokument>" act=… chars=…` s řádky obsahu a `data` v JSON.
 */
import http from "node:http";
import type net from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { resetShareProbe } from "../share";
import type { BuildResult, CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import type { KernelApi } from "./kernel";
import { MemoryWorkspace } from "./memory-workspace";
import { formatFull, formatShort, toJson } from "./protocol";
import { runScript } from "./run";
import { forgetLastLink } from "./share-out";

const PAGE = "https://www.mnastrojarna.cz/cad";
const kernel = () =>
  ({
    generation: () => 1,
    build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
    asmParts: async () => [],
    stepSplit: async () => null,
  }) as unknown as KernelApi;
/** CLI / HTTP: žádné `ui` (bez schránky a bez konzole prohlížeče) */
const cli = (): EngineHost => ({ kernel: kernel(), files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now(), share: { base: PAGE, store: null } });

beforeEach(() => {
  setLang("cs");
  forgetLastLink();
  setHostAssets({ share: { page: PAGE, store: null, linkPage: PAGE } });
});
afterEach(() => {
  setHostAssets({});
  resetShareProbe();
  setLang("cs");
});

const DRAFT = "2d nový Pokus\n2d obdélník 0,0 @80,40\n2d kružnice 40,20 8\n";
const SCRIPT = `${DRAFT}sdílet heslo Pokus-77\nodkaz kopírovat\nodkaz zpráva\nodkaz whatsapp\nodkaz e-mail`;

/** zachytávací úložiště krátkých odkazů (jen v testu – nikdy produkce) */
let srv: http.Server;
let store = "";
beforeAll(async () => {
  srv = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const u = new URL(req.url ?? "/", "http://x");
      res.setHeader("content-type", "application/json");
      if (u.search === "?ping") return res.end(JSON.stringify({ ok: true, v: 1, max_bytes: 26_214_400, chunk_bytes: 8_388_608, max_days: 90 }));
      if (req.method === "POST") return res.end(JSON.stringify({ id: "Pk7aaaaaaa", del: "d".repeat(24), exp: Math.round(Date.now() / 1000) + 864000, size: Number(u.searchParams.get("total")) }));
      res.statusCode = 404;
      res.end("{}");
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  store = `http://127.0.0.1:${(srv.address() as net.AddressInfo).port}/cad/share/`;
});
afterAll(() => new Promise<void>((r) => srv.close(() => r())));

type Entry = { line?: number; kind?: string; code?: string; data?: Record<string, string> };

describe("odkaz kopírovat | zpráva | whatsapp | e-mail v CLI – obsah tlačítka v protokolu a JSON", () => {
  it("plný protokol: adresa, text zprávy, wa.me a mailto jako výpis = L<n> link act=…", async () => {
    const r = await runScript(new MemoryWorkspace(), SCRIPT, cli());
    const full = formatFull(r);
    expect(r.counts.errors, full).toBe(0);
    expect(full).toMatch(/= L5 link "Pokus" act=copy chars=\d+/);
    expect(full).toMatch(/= L6 link "Pokus" act=message chars=\d+/);
    expect(full).toMatch(/= L7 link "Pokus" act=whatsapp chars=\d+/);
    expect(full).toMatch(/= L8 link "Pokus" act=email chars=\d+/);
    const url = /act=copy chars=\d+\n {2}(\S+)/.exec(full)![1];
    expect(url).toMatch(/^https:\/\/www\.mnastrojarna\.cz\/cad#s=1dpk\./);
    expect(full).toContain("Mnástrojárna CAD – sdílený dokument „Pokus“");
    expect(full).toContain("Odkaz je chráněný heslem – pošlu ho zvlášť.");
    expect(full).toMatch(/https:\/\/wa\.me\/\?text=\S+/);
    expect(full).toMatch(/mailto:\?subject=\S+&body=\S+/);
    const wa = /https:\/\/wa\.me\/\?text=(\S+)/.exec(full)![1];
    expect(decodeURIComponent(wa)).toContain(url);
    // schránka v CLI zůstává ℹ ui.no-view – nikdy tichý ✓ „zkopírováno“
    expect(full).toMatch(/ℹ L5 ui\.no-view .*zkopírovat odkaz do schránky/);
  });

  it("stručný protokol (výchozí výstup CLI): s krátkým odkazem úložiště wa.me a mailto přímo, s dlouhým odkazem odkaz na protocol-full.txt", async () => {
    setHostAssets({ share: { page: PAGE, store, linkPage: PAGE } });
    const r = await runScript(new MemoryWorkspace(), `${DRAFT}sdílet úložiště heslo Pokus-77\nodkaz zpráva\nodkaz whatsapp\nodkaz e-mail`, { ...cli(), share: { base: PAGE, store } });
    const short = formatShort(r);
    expect(short).toMatch(/= L5 link "Pokus" act=message/);
    expect(short).toContain("Mnástrojárna CAD – sdílený dokument „Pokus“");
    expect(short).toMatch(/= L6 link "Pokus" act=whatsapp chars=\d+\n {2}https:\/\/wa\.me\/\?text=\S+/);
    expect(short).toMatch(/= L7 link "Pokus" act=email chars=\d+\n {2}mailto:\?subject=\S+&body=\S+/);
    // dlouhý odkaz (dokument v adrese) se do rozpočtu 2 kB nevejde – stručný protokol odkáže na plný (žádné tiché zahození)
    setHostAssets({ share: { page: PAGE, store: null, linkPage: PAGE } });
    const long = formatShort(await runScript(new MemoryWorkspace(), SCRIPT, cli()));
    expect(long).toMatch(/… \d+ entries \d+B in protocol-full\.txt/);
  });

  it("JSON: položky link nesou act, url, text zprávy a href tlačítka", async () => {
    const r = await runScript(new MemoryWorkspace(), SCRIPT, cli());
    const j = JSON.parse(toJson(r)) as { entries: Entry[] };
    const links = j.entries.filter((e) => e.data?.act);
    expect(links.map((e) => e.data!.act)).toEqual(["copy", "message", "whatsapp", "email"]);
    const [copy, message, wa, mail] = links.map((e) => e.data!);
    expect(copy.url).toMatch(/#s=/);
    expect(message.text).toContain(copy.url);
    expect(wa.href).toBe(`https://wa.me/?text=${encodeURIComponent(message.text)}`);
    const q = new URLSearchParams(mail.href.replace(/^mailto:\?/, ""));
    expect(q.get("subject")).toBe("Mnástrojárna CAD – Pokus");
    expect(q.get("body")).toBe(message.text);
  });

  it("EN: stejný výpis (act= je klíč, ne překlad)", async () => {
    setLang("en");
    const r = await runScript(new MemoryWorkspace(), `${DRAFT}share password Pokus-77\nlink whatsapp\nlink email`, cli());
    const full = formatFull(r);
    expect(full).toMatch(/= L5 link "Pokus" act=whatsapp/);
    expect(full).toMatch(/= L6 link "Pokus" act=email/);
  });
});
