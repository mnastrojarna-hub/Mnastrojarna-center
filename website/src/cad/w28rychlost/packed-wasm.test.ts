import { describe, expect, it } from "vitest";
import { wasmFetch } from "./packed-wasm";

const W = "/_next/static/media/jadro.0c88.wasm";
function net(answer: (u: string) => Response | Error) {
  const asked: string[] = [];
  const plain = (async (u: string) => {
    asked.push(u);
    const a = answer(u);
    if (a instanceof Error) throw a;
    return a;
  }) as unknown as typeof fetch;
  return { asked, plain };
}
const br = (type = "application/wasm") => new Response("zabalené", { headers: { "content-encoding": "br", "content-type": type } });
const orig = () => new Response("celé", { headers: { "content-type": "application/wasm" } });

describe("stažení zabaleného jádra", () => {
  it("řekne si rovnou o zabalenou kopii a originál nestahuje", async () => {
    const n = net((u) => (u.endsWith(".br") ? br() : orig()));
    expect(await (await wasmFetch(n.plain, true).fetch(W)).text()).toBe("zabalené");
    expect(n.asked).toEqual([`${W}.br`]);
  });
  it("jiný typ obsahu se opraví (jinak by se jádro nepřekládalo za běhu stahování)", async () => {
    const r = await wasmFetch(net(() => br("application/octet-stream")).plain, true).fetch(W);
    expect(r.headers.get("content-type")).toBe("application/wasm");
  });
  it("kopie chybí, server ji neoznačí jako zabalenou nebo síť spadne → originál", async () => {
    for (const bad of [() => new Response("", { status: 404 }), () => new Response("??"), () => new TypeError("síť")]) {
      const n = net((u) => (u.endsWith(".br") ? bad() : orig()));
      expect(await (await wasmFetch(n.plain, true).fetch(W)).text()).toBe("celé");
      expect(n.asked).toEqual([`${W}.br`, W]);
    }
  });
  it("po nezdařeném spuštění jen celý originál; ostatní soubory beze změny", async () => {
    const n = net(orig);
    const f = wasmFetch(n.plain, true);
    f.whole();
    await f.fetch(W);
    await f.fetch("/cad/x.json");
    await wasmFetch(n.plain, false).fetch(W);
    expect(n.asked).toEqual([`${W}?cele`, "/cad/x.json", W]);
  });
});
