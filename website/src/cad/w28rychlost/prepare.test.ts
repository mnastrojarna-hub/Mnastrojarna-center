import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "../i18n";
import { makeKernelClient, type KernelTransport } from "../kernel-client";

/** vlákno jádra na papíře: co dostalo a kolikrát se spustilo */
function fake() {
  const log: string[] = [];
  let on: Parameters<KernelTransport["spawn"]>[0] | null = null;
  const t: KernelTransport = {
    cancellable: true,
    spawn(o) {
      on = o;
      log.push("start");
      return {
        post: (m) => {
          const e = m as unknown as { id: number; op: string };
          log.push(e.op);
          queueMicrotask(() => on === o && o.message({ id: e.id, ok: true } as never));
        },
        terminate: () => log.push("konec"),
      };
    },
  };
  return { log, t, fail: (text: string) => on!.error(text) };
}

describe("předem spuštěné vlákno jádra (VE28-11)", () => {
  const before = getLang();
  afterEach(() => setLang(before));

  it("prepare() vlákno jen spustí, nic mu nepošle, a první požadavek použije totéž vlákno", async () => {
    setLang("cs");
    const f = fake();
    const k = makeKernelClient(f.t);
    k.prepare();
    k.prepare();
    expect(f.log).toEqual(["start"]);
    await k.init();
    expect(f.log).toEqual(["start", "init"]);
    k.prepare();
    expect(f.log).toEqual(["start", "init"]);
  });
  it("cizí jazyk dostane i předem spuštěné vlákno, dřív než první požadavek a jen jednou", async () => {
    setLang("en");
    const f = fake();
    const k = makeKernelClient(f.t);
    k.prepare();
    expect(f.log).toEqual(["start"]);
    await k.init();
    await k.init();
    expect(f.log).toEqual(["start", "lang", "init", "init"]);
  });
  it("vlákno, které se předem nespustilo, se s prvním požadavkem pustí znovu", async () => {
    setLang("cs");
    const f = fake();
    const k = makeKernelClient(f.t);
    k.prepare();
    f.fail("script error");
    await k.init();
    expect(f.log).toEqual(["start", "konec", "start", "init"]);
  });
});
