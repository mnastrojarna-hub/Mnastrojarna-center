/** VE28-17: velká sestava ze sdíleného odkazu na mobilu – paměť zařízení a hotové tvary dílů v odkazu. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { helperCount } from "@/components/cad/import-watch";
import { deviceMem, smallDevice } from "./device";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";

describe("VE28-17: paměť zařízení", () => {
  it("iPhone a iPad paměť neprozradí, přesto se nepočítají jako počítač s 8 GB", () => {
    expect(smallDevice(deviceMem({ userAgent: IPHONE, maxTouchPoints: 5 }))).toBe(true);
    expect(smallDevice(deviceMem({ userAgent: MAC, maxTouchPoints: 5 }))).toBe(true); // iPad se hlásí jako Mac
    expect(smallDevice(deviceMem({ userAgent: MAC, maxTouchPoints: 0 }))).toBe(false);
    expect(smallDevice(deviceMem({ userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile", deviceMemory: 8 }))).toBe(true);
    expect(deviceMem({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140", deviceMemory: 8 })).toBe(8);
    expect(deviceMem({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Firefox/140" })).toBe(8);
  });
  it("na mobilu nejedou pomocná jádra navíc", () => {
    expect(helperCount(111, 6, deviceMem({ userAgent: IPHONE }))).toBe(0);
    expect(helperCount(111, 6, 8)).toBe(3);
  });
});

describe("VE28-17: nabídka rychlého otevření", () => {
  it("tvar z odkazu platí jen ve verzi, která ho spočítala", async () => {
    const { forgetShapes, hasShape, noteShapes } = await import("./file-shapes");
    noteShapes({ shapes: { app: "v2", parts: { a: "QUJD" } } });
    expect([hasShape("a", "v2"), hasShape("a", "v3"), hasShape("b", "v2")]).toEqual([true, false, false]);
    forgetShapes();
  });
});

describe("VE28-17: hotové tvary dílů jdou v krátkém odkazu", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("odesílatel je přiloží bez přesných těles, příjemce je dostane; dlouhý odkaz je nenese", async () => {
    const { createShareLink, openShareLink, parseShareInput } = await import("../share");
    let saved = new Uint8Array();
    vi.stubGlobal("fetch", async (u: string, o: { method?: string; body?: Uint8Array } = {}) => {
      const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { "content-type": "application/json" } });
      if (/ping/.test(u)) return json({ ok: true, v: 3, max_bytes: 1e8, chunk_bytes: 1e7, max_days: 90, perm: true, client_id: true });
      if (o.method === "POST" || o.method === "PUT") {
        if (o.body?.byteLength) saved = new Uint8Array(o.body);
        const id = /id=([\w-]+)/.exec(u)?.[1] ?? "x";
        return json({ id, del: "d", exp: Math.round(Date.now() / 1000) + 86400, size: saved.length });
      }
      return new Response(saved, { headers: { "content-type": "application/octet-stream" } });
    });
    const part = { app: "mnastrojarna-cad", version: 2, name: "Díl", material: "", features: [] };
    const doc = { app: "mnastrojarna-cad", version: 2, name: "S", material: "", kind: "assembly", features: [], components: [{ id: "c1", name: "Díl", source: { kind: "part", doc: part }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }] } as never;
    const shapes = async () => ({ app: "v", parts: { k: "QUJD" }, bodies: { k: "REVG" } });
    const store = "https://example.test/cad/share/";
    const r = await createShareLink(doc, { days: 1, mode: "self", store, shapes });
    const o = await openShareLink(parseShareInput(r.url)!, undefined, { store });
    expect(o.ok && o.payload.shapes).toEqual({ app: "v", parts: { k: "QUJD" } });
    const long = await createShareLink(doc, { days: 1, mode: "link", shapes });
    const l = await openShareLink(parseShareInput(long.url)!);
    expect(l.ok && l.payload.shapes).toBeUndefined();
  });
});
