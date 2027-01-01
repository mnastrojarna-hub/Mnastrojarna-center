/** SO28 v živé relaci: omezená pozvánka – starší program a agent se nepřipojí, práva mění jen zakladatel, účastník je převezme ze slotu. */
import { afterAll, beforeAll, expect, it } from "vitest";
import { deriveInvite, sealJson, setLiveKdfIterations, unsealJson } from "./crypto";
import { MemoryStore } from "./php";
import { LiveSession } from "./session";
import { MemoryHub } from "./transport";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));
const O = { ver: "t", flushMs: 5, snapMs: 60, snapMaxMs: 300, joinTimeoutMs: 4000, storeWaitMs: 200 };

it("omezená pozvánka: připojí se jen okno, které umí zavřít výstupy; změna práv dorazí bez nové pozvánky", async () => {
  const hub = new MemoryHub({ delay: 2 });
  const store = new MemoryStore();
  const A = await LiveSession.host({ transport: hub.client("A"), name: "Jana", store, ...O });
  A.setLocal({ tabs: [] });
  const inv = await A.createInvite("view", undefined, []);
  const free = await A.createInvite("view");
  await expect(LiveSession.join(inv.code, { transport: hub.client("B"), name: "Agent", store, ...O })).rejects.toMatchObject({ reason: "restricted" });
  const G = await LiveSession.join(inv.code, { transport: hub.client("C"), name: "Petr", store, limited: true, ...O });
  const F = await LiveSession.join(free.code, { transport: hub.client("D"), name: "Eva", store, limited: true, ...O });
  expect([G.limit, F.limit, G.canWrite]).toEqual([[], null, false]);
  const seen: string[] = [];
  G.on("limit", (r) => void seen.push(r.join()));
  expect(await A.setInviteRights(inv.id, ["save", "export"])).toBe(true);
  expect(await G.askLimit()).toEqual(["save", "export"]);
  expect(seen).toEqual(["save,export"]);
  // neomezené pozvánce práva dodatečně vzít nejde a účastník je měnit nemůže
  expect(await A.setInviteRights(free.id, [])).toBe(false);
  expect(await G.setInviteRights(inv.id, ["share"])).toBe(false);
  // obálka má jiné číslo protokolu (starší stránka hlásí jinou verzi) a práva přepsaná bez podpisu zakladatele neplatí
  const { lobby, kek } = await deriveInvite(inv.code);
  const slot = store.slots.get(`l-${lobby}`)!;
  const env = (await unsealJson<Record<string, unknown>>(kek, new TextDecoder().decode(slot.data), "env|store"))!;
  expect(env.p).toBe(4);
  slot.data = new TextEncoder().encode(await sealJson(kek, { ...env, lim: ["save", "export", "print", "share"] }, "env|store"));
  expect(await G.askLimit()).toBeNull();
  for (const s of [G, F, A]) await s.leave();
});
