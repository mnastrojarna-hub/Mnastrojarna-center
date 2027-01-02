/** ZV28-04: průběh výpočtu na stránce uživatele přes vzdálený plugin – procenta, zbývající čas, zavřená stránka, čekání */
import { afterEach, beforeEach, expect, it } from "vitest";
import { setLang } from "../i18n";
import { MemoryStore } from "../live/php";
import { getResult, newJobCode, putJob, putResult, type JobResult } from "../w27mcp/link";
import { makeServer } from "../w27mcp/server";
import { checkWork, type WorkState } from "./prubeh";

beforeEach(() => setLang("cs"));
afterEach(() => setLang("cs"));
const WORK: WorkState = { op: "clash", what: "Kontroluji kolize", pct: 62, elapsed: 34, left: 40, since: 1, wait: "yes", ask: 40, line: 3, lines: 5 };
type Out = { content: { text: string }[]; structuredContent: Record<string, unknown>; isError?: boolean };

const setup = async () => {
  const store = new MemoryStore();
  const serve = makeServer({ version: "t", store, reportUrl: null });
  const code = newJobCode();
  await putJob(store, code, { v: 1, script: "kvádr 1 1 1", title: "", lang: "cs", at: Date.now() });
  const stav = async (args: Record<string, unknown> = {}) => {
    const r = await serve(new Request("http://x/mcp", { method: "POST", headers: { "content-type": "application/json", "accept-language": "cs" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "stav", arguments: { code, ...args } } }) }));
    return ((await r.json()) as { result: Out }).result;
  };
  return { store, code, stav, put: (r: Partial<JobResult>) => putResult(store, code, { v: 1, state: "running", at: Date.now(), ...r }) };
};

it("běžící výpočet: procenta, zbývající čas a rada čekat; stejná data větou, řádkem i v JSON", async () => {
  const { stav, put } = await setup();
  await put({ work: WORK, beat: Date.now() });
  const r = await stav();
  expect(r.content[0].text).toContain("řádek 3 z 5 · Kontroluji kolize: 62 % · běží 34 s · zbývá asi 40 s – počkej");
  expect(r.content[0].text).toContain("= progress state=running op=clash pct=62 elapsed=34 left=40 since=1 wait=yes ask=40 line=3/5");
  expect(r.structuredContent).toMatchObject({ state: "running", progress: { percent: 62, remaining_s: 40, wait: "yes", page_open: true } });
  // neznámo zůstane neznámem i přes přenos
  await put({ work: { ...WORK, pct: null, left: null }, beat: Date.now() });
  expect((await stav()).content[0].text).toContain("kolik zbývá: neznámo");
});
it("stránka, která se přestala hlásit, se za počítající nevydává", async () => {
  const { stav, put } = await setup();
  await put({ work: WORK, beat: Date.now() - 120_000 });
  const r = await stav();
  expect(r.content[0].text).toMatch(/už 12\d s neohlásila/);
  expect(r.structuredContent).toMatchObject({ progress: { page_open: false }, next: expect.stringContaining("odkaz") });
});
it("wait počká na výsledek a souběžné volání neblokuje", async () => {
  const { stav, put } = await setup();
  await put({ work: WORK, beat: Date.now() });
  const t = Date.now();
  const long = stav({ wait: 10 });
  expect((await stav()).structuredContent.state).toBe("running");
  expect(Date.now() - t).toBeLessThan(2000);
  await put({ state: "done", ok: true, text: "MCAD/1 OK", work: undefined });
  expect((await long).structuredContent.state).toBe("done");
  expect(Date.now() - t).toBeLessThan(6000);
  for (const wait of [21, -1, 1.5, "5"]) expect((await stav({ wait })).isError).toBe(true);
}, 15_000);
it("průběh ze slotu se ořízne na známé údaje", async () => {
  expect(checkWork("x")).toBeNull();
  expect(checkWork({ pct: 1e9, left: -5, what: "a\n".repeat(900), wait: "hned", ask: 1e9, line: "1" })).toMatchObject({ pct: 99, left: null, wait: "unsure", ask: 300, elapsed: 0 });
  expect(checkWork({ what: "a\n".repeat(900) })!.what.length).toBeLessThanOrEqual(120);
  const { store, code, put } = await setup();
  await put({ state: "done", ok: true, work: WORK, beat: 1 });
  expect((await getResult(store, code))!.work).toBeUndefined();
});
it("obrázek místa chyby projde jen jako PNG do dané velikosti", async () => {
  const { stav, put } = await setup();
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]).toString("base64");
  await put({ state: "done", ok: false, text: "✗", shot: png });
  const r = await stav();
  expect(r.content[1]).toMatchObject({ type: "image", mimeType: "image/png", data: png });
  expect(JSON.stringify(r.structuredContent)).not.toContain(png);
  await put({ state: "done", ok: false, shot: "PHN2Zz4=" });
  expect((await stav()).content).toHaveLength(1);
});
