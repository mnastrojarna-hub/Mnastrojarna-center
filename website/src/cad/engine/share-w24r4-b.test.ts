/**
 * Vlna 24, kolo 4 (stopa b) – mapa rozhraní, samostatný 2D CAD a sdílení (2DSH-011, 2DSH-012, 2DSH-015 až 2DSH-018):
 * tlačítka dialogu Sdílet odkazem mají textové příkazy nad posledním odkazem – `odkaz kopírovat`, `odkaz zpráva`,
 * `odkaz whatsapp`, `odkaz e-mail`, `odkaz zneplatnit`; samostatný 2D výkres se sdílí s heslem a ověří textem.
 * Engine = konzole aplikace (s háčkem schránky) i CLI (bez něj); úložiště je zachytávací server v testu.
 */
import http from "node:http";
import type net from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { resetShareProbe } from "../share";
import type { BuildResult, CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import type { KernelApi } from "./kernel";
import { MemoryWorkspace } from "./memory-workspace";
import { formatConsole, formatFull } from "./protocol";
import { runScript } from "./run";
import { forgetLastLink } from "./share-out";

const PAGE = "https://www.mnastrojarna.cz/cad";
const fakeKernel = () =>
  ({
    generation: () => 1,
    build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
    asmParts: async () => [],
    stepSplit: async () => null,
  }) as unknown as KernelApi;
const clip: string[] = [];
/** konzole aplikace: schránka jako `copyText` v cad-app.tsx; bez `app` = CLI (žádná schránka) */
const hostOf = (o: { app?: boolean; store?: string | null } = {}): EngineHost => ({
  kernel: fakeKernel(),
  files: memoryFileSink(),
  inputs: memoryFileSource({}),
  now: () => Date.now(),
  share: { base: PAGE, store: o.store ?? null },
  ...(o.app ? { ui: { clipboard: async (t: string) => (clip.push(t), true) } } : {}),
});

beforeEach(() => {
  setLang("cs");
  clip.length = 0;
  forgetLastLink();
  setHostAssets({ share: { page: PAGE, store: null, linkPage: PAGE } });
});
afterEach(() => {
  setHostAssets({});
  resetShareProbe();
});

const DRAFT = "2d nový Deska\n2d obdélník 0,0 @100,50\n2d kružnice 50,25 10\n";

describe("rozbor: odkaz kopírovat | zpráva | whatsapp | e-mail | zneplatnit (CS / EN / DE)", () => {
  it("podpříkazy jsou tlačítka dialogu Sdílet, další slova = chyba", () => {
    const act = (t: string) => (parseAgentText(t).ops[0] as { cmd?: { act?: string } } | undefined)?.cmd?.act;
    expect(act("odkaz kopírovat")).toBe("copy");
    expect(act("link copy")).toBe("copy");
    expect(act("link kopieren")).toBe("copy");
    expect(act("odkaz zpráva")).toBe("message");
    expect(act("link message")).toBe("message");
    expect(act("odkaz whatsapp")).toBe("whatsapp");
    expect(act("odkaz e-mail")).toBe("email");
    expect(act("link email")).toBe("email");
    expect(act("odkaz zneplatnit")).toBe("revoke");
    expect(act("link revoke")).toBe("revoke");
    expect(act("link widerrufen")).toBe("revoke");
    expect(JSON.stringify(parseAgentText("odkaz kopírovat navíc").errors)).toMatch(/bez dalších voleb/);
    expect(JSON.stringify(parseAgentText("odkaz neco").errors)).toMatch(/kopírovat, zpráva, whatsapp, e-mail, zneplatnit/);
  });
});

describe("2DSH-015 – samostatný 2D výkres chráněný heslem textem", () => {
  it("sdílet heslo X: odkaz s heslem (pw=1, content=draft), s heslem se otevře, bez hesla ✗ password", async () => {
    const r = await runScript(new MemoryWorkspace(), `${DRAFT}sdílet heslo Tajne-123\nodkaz ověřit heslo Tajne-123\nodkaz ověřit`, hostOf());
    const full = formatFull(r);
    expect(full).toMatch(/= L4 link "Deska" .*pw=1 .*content=draft/);
    expect(full).toMatch(/✓ L5 .*odkaz se otevře .*2D výkres/);
    expect(full).toMatch(/✗ L6 share\.link-broken .*password/);
  });
});

describe("2DSH-011, 2DSH-012, 2DSH-017, 2DSH-018 – kopírovat odkaz, zprávu, WhatsApp a e-mail z 2D výkresu", () => {
  it("v aplikaci: odkaz kopírovat / zpráva do schránky (stejný text jako dialog), WhatsApp a e-mail jako adresy tlačítek", async () => {
    const r = await runScript(new MemoryWorkspace(), `${DRAFT}sdílet heslo Tajne-123\nodkaz kopírovat\nodkaz zpráva\nodkaz whatsapp\nodkaz e-mail`, hostOf({ app: true }));
    const out = formatConsole(r);
    expect(r.counts.errors, out).toBe(0);
    const url = /URL: (\S+)/.exec(out)![1];
    expect(url).toMatch(/#s=1dpk\./); // dlouhý odkaz s heslem (úložiště vypnuté)
    // sdílet + kopírovat + zpráva = 3× schránka; kopírovat dá přesně adresu, zpráva text dialogu s adresou a heslem
    expect(clip[1]).toBe(url);
    expect(clip[2]).toMatch(/^Mnástrojárna CAD – sdílený dokument „Deska“ \(platí do .*\):\n/);
    expect(clip[2]).toContain(url);
    expect(clip[2]).toMatch(/Odkaz je chráněný heslem – pošlu ho zvlášť\./);
    expect(out).toMatch(/✓ odkaz „Deska“ \(\d+ znaků\) připraven ke vložení do zprávy/);
    expect(out).toMatch(/Zpráva s odkazem:\n {2}Mnástrojárna CAD – sdílený dokument „Deska“/);
    const wa = /WhatsApp: (\S+)/.exec(out)![1];
    expect(wa.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(wa.slice("https://wa.me/?text=".length))).toBe(clip[2]);
    const mail = /E-mail: (\S+)/.exec(out)![1];
    const q = new URLSearchParams(mail.replace(/^mailto:\?/, ""));
    expect(q.get("subject")).toBe("Mnástrojárna CAD – Deska");
    expect(q.get("body")).toBe(clip[2]);
  });

  it("v CLI: adresa a zpráva v protokolu, schránka ℹ ui.no-view (nikdy tichý ✓ „zkopírováno“)", async () => {
    const r = await runScript(new MemoryWorkspace(), `${DRAFT}sdílet\nodkaz kopírovat\nodkaz zpráva`, hostOf());
    const full = formatFull(r);
    expect(full).toMatch(/ℹ L5 ui\.no-view .*zkopírovat odkaz do schránky/);
    expect(full).toMatch(/ℹ L6 ui\.no-view .*zkopírovat zpráva s odkazem do schránky/);
    expect(formatConsole(r)).not.toMatch(/zkopírováno do schránky/);
  });

  it("bez sdílení = ✗ s pokynem, změněný výkres po sdílení = ⚠ share.stale místo ✓", async () => {
    const a = await runScript(new MemoryWorkspace(), `${DRAFT}odkaz kopírovat`, hostOf({ app: true }));
    expect(formatConsole(a)).toMatch(/✗ .*zatím žádný sdílený odkaz – vytvořte ho příkazem „sdílet“/);
    const b = await runScript(new MemoryWorkspace(), `${DRAFT}sdílet\n2d kružnice 10,10 3\nodkaz kopírovat`, hostOf({ app: true }));
    expect(formatFull(b)).toMatch(/⚠ L6 share\.stale/);
  });
});

describe("2DSH-016 – zneplatnit sdílený odkaz textem", () => {
  let srv: http.Server;
  let store = "";
  const files = new Map<string, Buffer>();
  const deleted: { id: string; token: string | undefined }[] = [];
  beforeAll(async () => {
    srv = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const u = new URL(req.url ?? "/", "http://x");
        res.setHeader("content-type", "application/json");
        if (u.search === "?ping") return res.end(JSON.stringify({ ok: true, v: 1, max_bytes: 26_214_400, chunk_bytes: 8_388_608, max_days: 90 }));
        if (req.method === "POST") {
          const id = `Rv${files.size}aaaaaaaa`.slice(0, 10);
          files.set(id, Buffer.concat(chunks));
          return res.end(JSON.stringify({ id, del: "t".repeat(24), exp: Math.round(Date.now() / 1000) + 864000, size: Number(u.searchParams.get("total")) }));
        }
        if (req.method === "DELETE") {
          const id = u.searchParams.get("id") ?? "";
          deleted.push({ id, token: req.headers["x-delete-token"] as string | undefined });
          files.delete(id);
          return res.end("{}");
        }
        res.statusCode = 404;
        res.end("{}");
      });
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
    store = `http://127.0.0.1:${(srv.address() as net.AddressInfo).port}/cad/share/`;
  });
  afterAll(() => new Promise<void>((r) => srv.close(() => r())));

  it("krátký odkaz úložiště: odkaz zneplatnit smaže dokument tokenem (✓), další kopírování = ✗ zneplatněn", async () => {
    setHostAssets({ share: { page: PAGE, store, linkPage: PAGE } });
    const r = await runScript(new MemoryWorkspace(), `${DRAFT}sdílet úložiště\nodkaz zneplatnit\nodkaz kopírovat`, hostOf({ app: true, store }));
    const full = formatFull(r);
    expect(full).toMatch(/= L4 link "Deska" .*mode=self/);
    expect(deleted).toHaveLength(1);
    expect(deleted[0].token).toBe("t".repeat(24));
    expect(files.has(deleted[0].id)).toBe(false);
    expect(full).toMatch(/✓ L5 odkaz zneplatněn – šifrovaný dokument „Deska“ byl ze serveru smazán/);
    expect(full).toMatch(/✗ L6 .*byl zneplatněn – nový vytvoří „sdílet“/);
  });

  it("dlouhý odkaz (dokument v adrese) zneplatnit nejde: ✗ s důvodem, nic se nesmaže", async () => {
    deleted.length = 0;
    const r = await runScript(new MemoryWorkspace(), `${DRAFT}sdílet odkazem\nodkaz zneplatnit`, hostOf({ app: true }));
    expect(formatFull(r)).toMatch(/✗ L5 .*tento odkaz zneplatnit nejde – dokument je celý v adrese odkazu/);
    expect(deleted).toHaveLength(0);
  });
});
