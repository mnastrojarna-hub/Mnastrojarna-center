/**
 * Integrace kola 12 – celá brána (vitest, 683 souborů souběžně) jednou spadla v `live/session.test.ts`
 * „zakladatel ukončí relaci všem; účastník odejde – ostatní pokračují“: odešlý účastník zůstal zakladateli v seznamu.
 * Příčina: `onPresence` je asynchronní (dešifrování nové přítomnosti); starší volání, které čeká na dešifrování, doběhne
 * až po novějším (bez čekání – vše z mezipaměti) a přepíše seznam starým stavem i s odešlým účastníkem.
 * Test závod vyvolá deterministicky: dešifrování přítomnosti účastníka C se zpozdí, C změní jméno (nová přítomnost) a hned odejde.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const slow = { key: "", ms: 0 };
vi.mock("../live/crypto", async (orig) => {
  const m = await orig<typeof import("../live/crypto")>();
  return {
    ...m,
    unsealJson: async (k: CryptoKey, s: string, aad: string) => {
      const v = await m.unsealJson(k, s, aad);
      if (slow.ms && slow.key && aad.startsWith("pres|") && aad.endsWith(`|${slow.key}`)) await new Promise((r) => setTimeout(r, slow.ms));
      return v;
    },
  };
});

const { setLiveKdfIterations } = await import("../live/crypto");
const { LiveSession } = await import("../live/session");
const { MemoryHub } = await import("../live/transport");

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms: number) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(10);
  }
}

describe("živá relace – opožděné dešifrování přítomnosti nevrátí odešlého účastníka", () => {
  it("C změní jméno a hned odejde; zakladatel ho ze seznamu odebere a nevrátí", async () => {
    const hub = new MemoryHub();
    const o = (t: ReturnType<InstanceType<typeof MemoryHub>["client"]>, name: string) => ({ transport: t, name, ver: "test", flushMs: 5, joinTimeoutMs: 3000 });
    const A = await LiveSession.host(o(hub.client("A"), "Jana"));
    const vi_ = await A.createInvite("view");
    const B = await LiveSession.join(vi_.code, o(hub.client("B"), "Petr"));
    const C = await LiveSession.join(vi_.code, o(hub.client("C"), "Pavel"));
    try {
      await until(() => A.peers().length === 3, 8000);
      slow.key = C.peers().find((p) => p.me)!.id;
      slow.ms = 400;
      C.setName("Pavel Nový"); // nová přítomnost C – zakladatel ji dešifruje pomalu
      await sleep(60);
      await C.leave();
      await until(() => A.peers().length === 2, 3000);
      await sleep(800); // pomalé dešifrování mezitím doběhlo – seznam se nesmí vrátit na 3
      expect(A.peers().map((p) => p.name).sort()).toEqual(["Jana", "Petr"]);
    } finally {
      slow.ms = 0;
      for (const s of [C, B, A]) if (!s.ended) await s.leave().catch(() => undefined);
    }
  }, 30_000);
});
