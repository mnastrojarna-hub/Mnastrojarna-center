// Vlna 24 kolo 5 (K13, L9): odebrání JEDNOHO z více lidí na téže pozvánce. Kód pozvánky je nositelský (zná ho i odebraný),
// proto: nová epocha, klíče zbývajícím zabalené na jejich klíč identity (ECDH), náhradní pozvánka pro nové příchozí.
// Odebraný nic nerozšifruje ani nepodepíše a starým kódem se nepřipojí; zbývající pokračují bez nového odkazu.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { b64u, concatBytes, deriveInvite, fromUtf8, identityDhPriv, openFrom, pack, seal, setLiveKdfIterations, signBytes, unb64u, unpack, unseal, unsealJson, utf8 } from "./crypto";
import { MemoryStore } from "./php";
import { LiveSession, type LiveEndWhy, type LiveInvite } from "./session";
import { MemoryHub, type MemoryTransport, type WireMsg } from "./transport";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));

const box = (id: string, size = [40, 20, 10]) => ({ id, name: `Kvádr ${id}`, type: "box", size, position: [0, 0, 0], mode: "new" });
const ws = (features: ReturnType<typeof box>[], name = "Díl") => ({ tabs: [{ id: "t1", kind: "part", title: name, doc: { app: "mnastrojarna-cad", version: 2, name, material: "ocel", features } }] });
type W = ReturnType<typeof ws>;
const docOf = (s: LiveSession) => (s.workspace() as W | undefined)?.tabs?.[0]?.doc;
const sizeOf = (s: LiveSession, i = 0) => (docOf(s)?.features[i] as { size: number[] } | undefined)?.size[0];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 8000, step = 10) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(step);
  }
}
const open: LiveSession[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) if (!s.ended) await s.leave().catch(() => undefined);
});
const O = { ver: "test", flushMs: 5, joinTimeoutMs: 3000, storeWaitMs: 150 };
/** vnitřek relace (jen zkouška: co by měl v rukou upravený klient odebraného) */
type Inside = { sec: { e: number; sid: string; k: CryptoKey; wsRaw?: string }; idk: { priv: CryptoKey; pubRaw: string; privRaw: string }; myInvite: { kek: CryptoKey; lobby: string } | null; provenInv: Map<string, string> };
const inside = (s: LiveSession) => s as unknown as Inside;

async function setup(store?: MemoryStore) {
  const hub = new MemoryHub();
  const wire: { topic: string; m: WireMsg }[] = [];
  const orig = hub.deliver.bind(hub);
  hub.deliver = (from, msg: WireMsg) => (wire.push({ topic: from.topic, m: JSON.parse(JSON.stringify(msg)) as WireMsg }), orig(from, msg));
  const tr: Record<string, MemoryTransport> = {};
  const cli = (n: string) => (tr[n] = hub.client(n));
  const A = await LiveSession.host({ transport: cli("A"), name: "Jana", ...O, store });
  open.push(A);
  A.setLocal(ws([box("b1"), box("b2")]));
  await A.flush();
  const ie = await A.createInvite("edit");
  const iv = await A.createInvite("view");
  const join = (code: string, name: string, n: string) => LiveSession.join(code, { transport: cli(n), name, ...O, store }).then((s) => (open.push(s), s));
  // dva upravující na pozvánce k úpravám, dva nahlížející na pozvánce k nahlížení
  const B = await join(ie.code, "Petr", "B");
  const B2 = await join(ie.code, "Pavel", "B2");
  const C = await join(iv.code, "Eva", "C");
  const D = await join(iv.code, "Dana", "D");
  const all = [B, B2, C, D];
  await until(() => A.peers().length === 5 && all.every((x) => x.hasState && x.peers().length === 5));
  // zakladatel má doklad pozvánky od každého (s čím kdo přišel)
  await until(() => inside(A).provenInv.size === 4);
  return { hub, wire, tr, A, B, B2, C, D, ie, iv, join };
}

describe("L9: odebrání jednoho z více na téže pozvánce", { timeout: 60_000 }, () => {
  it("odebraný nahlížející: nic nerozšifruje, starým kódem se nepřipojí; kolega na téže pozvánce zůstane připojený s novým kódem; pozdě příchozí s náhradní pozvánkou projde", async () => {
    const store = new MemoryStore();
    const { wire, A, B, B2, C, D, ie, iv, join } = await setup(store);
    const before = { e: A.epoch, topic: A.topic };
    // co má v rukou odebraný (upravený klient, který zprávu o odebrání ignoruje)
    const cIn = { k: inside(C).sec.k, e: inside(C).sec.e, kek: inside(C).myInvite!.kek, idPriv: await identityDhPriv(inside(C).idk.privRaw) };
    const ended: LiveEndWhy[] = [];
    C.on("ended", (w) => ended.push(w));
    const dInv: { code: string }[] = [];
    D.on("myInvite", (i) => dInv.push(i));
    const cut = wire.length;

    const r = await A.removePeer(C.me);
    expect(r.ok).toBe(true);
    expect(r.revoked).toEqual([iv.id]);
    expect(r.replaced).toHaveLength(1);
    const iv2 = r.replaced[0] as LiveInvite;
    expect(iv2.role).toBe("view");
    expect(iv2.code).not.toBe(iv.code);
    expect(iv2.replaces).toBe(iv.id);
    expect(iv2.by).toBe("Eva");
    const old = A.invites().find((i) => i.id === iv.id)!;
    expect(old).toMatchObject({ why: "removed", by: "Eva", next: iv2.id });
    expect(old.revoked).toBeGreaterThan(0);
    expect(A.invites().find((i) => i.id === ie.id)?.revoked).toBeFalsy(); // pozvánka k úpravám dál platí

    await until(() => C.ended);
    expect(ended).toEqual(["removed"]);
    // zbývající: nová epocha bez nového odkazu; D (stejná pozvánka jako odebraná) dostal kód náhradní pozvánky
    expect(A.epoch).toBe(before.e + 1);
    expect(A.topic).not.toBe(before.topic);
    await until(() => [B, B2, D].every((x) => x.epoch === A.epoch));
    for (const x of [B, B2, D]) expect(x.ended).toBe(false);
    await until(() => D.inviteCode === iv2.code);
    expect(dInv.map((i) => i.code)).toEqual([iv2.code]);
    expect(B.inviteCode).toBe(ie.code); // jiná pozvánka – beze změny
    expect(B2.inviteCode).toBe(ie.code);
    // relace pokračuje: zakladatel i upravující zapisují, všichni vidí
    A.setLocal(ws([box("b1", [61, 20, 10]), box("b2")]));
    await until(() => [B, B2, D].every((x) => sizeOf(x) === 61));
    B.setLocal({ tabs: [{ ...(B.workspace() as W).tabs[0], doc: { ...(docOf(B) as W["tabs"][0]["doc"]), features: [box("b1", [61, 20, 10]), box("b2", [62, 20, 10])] } }] });
    await until(() => [A, B2, D].every((x) => sizeOf(x, 1) === 62));
    // D je po odebrání účastníka u zakladatele doložen náhradní pozvánkou
    await until(() => inside(A).provenInv.get(D.me) === iv2.id);

    // starým kódem se nikdo nepřipojí (ani odebraný); náhradním ano – pozdě příchozí dostane celý stav
    await expect(join(iv.code, "Eva znovu", "C2")).rejects.toMatchObject({ reason: "revoked" });
    const E = await join(iv2.code, "Olga", "E");
    await until(() => E.hasState && sizeOf(E, 1) === 62);
    expect(E.role).toBe("view");
    expect(E.epoch).toBe(A.epoch);

    // ── kryptografie: co viděl odebraný po drátě ──
    const after = wire.slice(cut);
    const rk = after.find((x) => x.m.k === "rk" && x.m.e === before.e);
    expect(rk).toBeTruthy();
    // „rk“ je ve staré epoše – odebraný ho rozšifruje, ale nic v něm pro něj není
    const ct = unb64u(rk!.m.x as string);
    const plain = await unseal(cIn.k, ct, `mncad-live|1|${rk!.m.e}|${rk!.m.f}|${rk!.m.s}|rk`);
    expect(plain).not.toBeNull();
    const body = JSON.parse(fromUtf8(await unpack(plain!))) as { e: number; keys: Record<string, string>; ek: string; w: Record<string, string> };
    expect(body.keys[iv.id]).toBeUndefined(); // zneplatněná pozvánka nové klíče nedostane
    for (const [id, sealed] of Object.entries(body.keys)) expect(await unsealJson(cIn.kek, sealed, `rk|${body.e}|${id}`)).toBeNull();
    expect(Object.keys(body.w).sort()).toEqual([B.me, B2.me, D.me].sort()); // každý zbývající zvlášť, odebraný ne
    expect(body.w[C.me]).toBeUndefined();
    for (const [id, sealed] of Object.entries(body.w)) {
      expect(await openFrom(cIn.idPriv, body.ek, sealed, `${body.e}|${C.me}`)).toBeNull();
      expect(await openFrom(cIn.idPriv, body.ek, sealed, `${body.e}|${id}`)).toBeNull();
    }
    // zprávy nové epochy starým klíčem relace nepřečte
    const newer = after.filter((x) => typeof x.m.e === "number" && (x.m.e as number) > before.e && typeof x.m.x === "string" && !Array.isArray(x.m.c));
    expect(newer.length).toBeGreaterThan(5);
    for (const x of newer) expect(await unseal(cIn.k, unb64u(x.m.x as string), `mncad-live|1|${x.m.e}|${x.m.f}|${x.m.s}|${x.m.k}`)).toBeNull();
    // obálka staré pozvánky ve slotu: „zneplatněno“ + klíče jen pro D (offline návrat), odebraný je neotevře
    const { lobby } = await deriveInvite(iv.code);
    const env = await unsealJson<{ x?: string; mv?: { e: number; ek: string; w: Record<string, string> } }>(cIn.kek, fromUtf8((await store.get(`l-${lobby}`))!), "env|store");
    expect(env?.x).toBe("revoked");
    expect(Object.keys(env!.mv!.w)).toEqual([D.me]);
    expect(await openFrom(cIn.idPriv, env!.mv!.ek, env!.mv!.w[D.me], `${env!.mv!.e}|${C.me}`)).toBeNull();
    expect(await openFrom(cIn.idPriv, env!.mv!.ek, env!.mv!.w[D.me], `${env!.mv!.e}|${D.me}`)).toBeNull();
  });

  it("odebraný upravující: nový klíč zápisu – starým nepodepíše nic (ani se znalostí nového tématu); druhý upravující na téže pozvánce zapisuje dál", async () => {
    const { hub, A, B, B2, C, D, ie } = await setup();
    const bIn = { wsRaw: inside(B).sec.wsRaw!, idk: inside(B).idk, me: B.me };
    expect(bIn.wsRaw).toBeTruthy();
    const r = await A.removePeer(B.me);
    expect(r.revoked).toEqual([ie.id]);
    const ie2 = r.replaced[0];
    expect(ie2.role).toBe("edit");
    await until(() => B.ended);
    await until(() => [B2, C, D].every((x) => x.epoch === A.epoch));
    await until(() => B2.inviteCode === ie2.code);
    expect(B2.canWrite).toBe(true);
    expect(inside(B2).sec.wsRaw).not.toBe(bIn.wsRaw); // nový klíč zápisu
    expect(C.inviteCode).not.toBe(ie2.code); // nahlížející kód k úpravám nedostal
    // B2 zapisuje novým klíčem – všichni přijmou
    B2.setLocal({ tabs: [{ ...(B2.workspace() as W).tabs[0], doc: { ...(docOf(B2) as W["tabs"][0]["doc"]), features: [box("b1", [77, 20, 10]), box("b2")] } }] });
    await until(() => [A, C, D].every((x) => sizeOf(x) === 77));
    // odebraný zná (nejhorší případ) nové téma a pošle do něj zápis podepsaný starým klíčem zápisu a svou identitou
    const forgedBefore = [A, B2, C].map((x) => x.stats.forged + x.stats.undecryptable);
    const spy = hub.client("B-zly");
    const room = await spy.join(A.topic, bIn.me);
    const e = A.epoch;
    const s = Date.now() * 1000 + 999_999;
    const aad = `mncad-live|1|${e}|${bIn.me}|${s}|op`;
    const junkKey = await crypto.subtle.importKey("raw", crypto.getRandomValues(new Uint8Array(32)), "AES-GCM", false, ["encrypt"]);
    const ct = await seal(junkKey, await pack(utf8(JSON.stringify({ n: 1, b: { t: Date.now() + 1e9, a: bIn.me, ops: [["s", "tabs\u001f\u001et1\u001fdoc\u001fname", "HACK"]] } }))), aad);
    const { importPriv } = await import("./crypto");
    const g = await signBytes(await importPriv(bIn.wsRaw), concatBytes(utf8(aad), ct));
    const h = await signBytes(bIn.idk.priv, concatBytes(utf8(aad), ct));
    await room.send({ v: 1, e, f: bIn.me, s, k: "op", x: b64u(ct), g, i: bIn.idk.pubRaw, h });
    await sleep(200);
    expect([A, B2, C].map((x) => x.stats.forged + x.stats.undecryptable).every((n, i) => n > forgedBefore[i])).toBe(true);
    for (const x of [A, B2, C, D]) expect(docOf(x)?.name).toBe("Díl");
    await room.leave();
  });

  it("zbývající offline během odebrání: po návratu nové klíče (staré téma / obálka ve slotu) a náhradní pozvánka – nic se neztratí", async () => {
    const store = new MemoryStore();
    const { tr, A, C, D, iv } = await setup(store);
    tr.D.setOnline(false);
    await sleep(100);
    const r = await A.removePeer(C.me);
    const iv2 = r.replaced[0];
    await until(() => C.ended);
    A.setLocal(ws([box("b1", [44, 20, 10]), box("b2")]));
    await A.flush();
    await sleep(300);
    tr.D.setOnline(true);
    await until(() => D.epoch === A.epoch && D.inviteCode === iv2.code && sizeOf(D) === 44, 10_000);
    expect(D.ended).toBe(false);
    void iv;
  });

  it("bez platného dokladu pozvánky (upravený klient) se nahradí všechny platné pozvánky – odebraný se nevrátí žádným kódem, ostatní pokračují", async () => {
    const { A, B, B2, C, D, ie, iv, join } = await setup();
    inside(A).provenInv.delete(C.me); // doklad od C nedorazil / nesedí
    const r = await A.removePeer(C.me);
    expect(r.revoked.sort()).toEqual([ie.id, iv.id].sort());
    expect(r.replaced.map((x) => x.role).sort()).toEqual(["edit", "view"]);
    const byRole = (role: string) => r.replaced.find((x) => x.role === role)!;
    await until(() => C.ended);
    await until(() => [B, B2, D].every((x) => x.epoch === A.epoch && !x.ended));
    await until(() => B.inviteCode === byRole("edit").code && B2.inviteCode === byRole("edit").code && D.inviteCode === byRole("view").code);
    await expect(join(iv.code, "Eva", "C2")).rejects.toMatchObject({ reason: "revoked" });
    await expect(join(ie.code, "Eva", "C3")).rejects.toMatchObject({ reason: "revoked" });
    A.setLocal(ws([box("b1", [33, 20, 10]), box("b2")]));
    await until(() => [B, B2, D].every((x) => sizeOf(x) === 33));
  });

  it("zneplatnění pozvánky (ne odebrání) dál odpojí všechny, kdo s ní přišli – klíče na identitu se nerozdávají", async () => {
    const { A, B, B2, C, D, iv } = await setup();
    const ends: LiveEndWhy[] = [];
    C.on("ended", (w) => ends.push(w));
    D.on("ended", (w) => ends.push(w));
    await A.revokeInvite(iv.id);
    await until(() => C.ended && D.ended);
    expect(ends).toEqual(["revoked", "revoked"]);
    await until(() => [B, B2].every((x) => x.epoch === A.epoch && !x.ended));
  });
});
