// Vlna 24 kolo 5 (K13, L1 + L9 + L10): živá relace na paměťovém přenosu – šifrování, podpisy zápisů, pozvánky
// (k úpravám / k nahlížení, zneplatnění, 10 dní, plná relace), pozdní příchod, zpoždění, ztráty a výpadek.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { LIVE_INVITE_DAYS, LIVE_MAX_PEERS } from "./config";
import { setLiveKdfIterations } from "./crypto";
import { ephRate, LiveJoinError, LiveSession, type LiveEndWhy, type LiveNotice } from "./session";
import { MemoryHub, MemoryTransport, type WireMsg } from "./transport";

beforeAll(() => setLiveKdfIterations(2000)); // ostré odvození (1,2 M iterací) by test zbytečně zdržovalo
afterAll(() => setLiveKdfIterations(null));

const box = (id: string, size = [40, 20, 10]) => ({ id, name: `Kvádr ${id}`, type: "box", size, position: [0, 0, 0], mode: "new" });
type F = { id: string; size?: number[] };
const ws = (features: F[], name = "Díl") => ({ tabs: [{ id: "t1", kind: "part", title: name, doc: { app: "mnastrojarna-cad", version: 2, name, material: "ocel", features } }] });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 8000, step = 10) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(step);
  }
  return Date.now() - t0;
}
const open: LiveSession[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) if (!s.ended) await s.leave().catch(() => undefined);
});
const track = <T extends LiveSession>(s: T) => (open.push(s), s);
const host = (t: MemoryTransport, name = "Jana", now?: () => number) => LiveSession.host({ transport: t, name, ver: "test", flushMs: 5, now }).then(track);
const join = (t: MemoryTransport, code: string, name: string, now?: () => number) => LiveSession.join(code, { transport: t, name, ver: "test", flushMs: 5, joinTimeoutMs: 3000, now }).then(track);
const docOf = (s: LiveSession) => (s.workspace() as ReturnType<typeof ws> | undefined)?.tabs?.[0]?.doc;

describe("živá relace – paměťový přenos", () => {
  it("L1: zakladatel upravuje, nahlížející i upravující vidí každou změnu (pozdě příchozí dostane celý stav)", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    await A.flush();
    const view = await A.createInvite("view");
    const edit = await A.createInvite("edit");
    expect(view.code).toMatch(/^[1-9A-HJ-NP-Za-km-z]{10}$/);
    expect(view.code).not.toBe(edit.code);
    const B = await join(hub.client("B"), view.code, "Petr");
    const C = await join(hub.client("C"), edit.code, "Eva");
    expect(B.role).toBe("view");
    expect(C.role).toBe("edit");
    expect(B.canWrite).toBe(false);
    expect(C.canWrite).toBe(true);
    await until(() => docOf(B)?.features.length === 1 && docOf(C)?.features.length === 1);
    A.setLocal(ws([box("b1", [55, 20, 10]), box("b2")]));
    await until(() => (docOf(B)?.features.length === 2 && docOf(C)?.features.length === 2) || false);
    expect(B.workspace()).toEqual(A.workspace());
    expect(C.workspace()).toEqual(A.workspace());
    // presence se jmény a barvami
    await until(() => A.peers().length === 3 && B.peers().length === 3);
    const names = A.peers().map((p) => p.name).sort();
    expect(names).toEqual(["Eva", "Jana", "Petr"]);
    expect(new Set(A.peers().map((p) => p.color)).size).toBe(3);
    expect(A.peers().find((p) => p.name === "Petr")?.role).toBe("view");
    // upravující (pozvánka k úpravám) zapisuje – vidí to zakladatel i nahlížející
    C.setLocal({ tabs: [{ ...(C.workspace() as ReturnType<typeof ws>).tabs[0], title: "Od Evy" }] });
    await until(() => (A.workspace() as ReturnType<typeof ws>).tabs[0].title === "Od Evy" && (B.workspace() as ReturnType<typeof ws>).tabs[0].title === "Od Evy");
  });

  it("příchozí upravující: jeho vlastní (prázdná) plocha před prvním snímkem stav ostatních nepřepíše; dílčí dávky před snímkem se aplikaci nehlásí", async () => {
    const hub = new MemoryHub({ delay: 40 });
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1"), box("b2")]));
    await A.flush();
    const inv = await A.createInvite("edit");
    const C = await join(hub.client("C"), inv.code, "Eva");
    const seen: unknown[] = [];
    C.on("workspace", (w) => seen.push(w));
    // hned po připojení (snímek ještě nedorazil) pošle aplikace svou výchozí prázdnou plochu
    expect(C.hasState).toBe(false);
    C.setLocal({ tabs: [] });
    await C.flush();
    await sleep(150);
    expect(docOf(A)?.features).toHaveLength(2);
    await until(() => C.hasState);
    expect(C.workspace()).toEqual(A.workspace());
    // a zakladatel mění dál
    A.setLocal(ws([box("b1", [70, 20, 10]), box("b2")]));
    await until(() => C.hasState && (docOf(C)?.features[0] as { size: number[] } | undefined)?.size[0] === 70);
    await sleep(200);
    expect(docOf(A)?.features).toHaveLength(2);
    expect(C.workspace()).toEqual(A.workspace());
    // aplikace dostala jen úplné stavy
    for (const w of seen) expect((w as ReturnType<typeof ws>).tabs[0].doc.features.every((f) => (f as { type?: string }).type === "box")).toBe(true);
  });

  it("zpráva „připojil(a) se“: zakladatel ji dostane o příchozím, příchozí ne o těch, které zastihl", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    const inv = await A.createInvite("view");
    const notesA: LiveNotice[] = [];
    A.on("notice", (n) => notesA.push(n));
    const B = await join(hub.client("B"), inv.code, "Petr");
    const notesB: LiveNotice[] = [];
    B.on("notice", (n) => notesB.push(n));
    await until(() => notesA.some((n) => n.kind === "joined") && B.peers().length === 2);
    await sleep(300);
    expect(notesA.filter((n) => n.kind === "joined").map((n) => (n as { peer: { name: string } }).peer.name)).toEqual(["Petr"]);
    expect(notesB.filter((n) => n.kind === "joined")).toHaveLength(0);
  });

  it("VERZE: jiná verze aplikace u účastníka → oba dostanou výzvu (jednou), žádný tichý rozjezd", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    const inv = await A.createInvite("edit");
    const notesA: LiveNotice[] = [];
    A.on("notice", (n) => notesA.push(n));
    const B = await LiveSession.join(inv.code, { transport: hub.client("B"), name: "Petr", ver: "test-novější", flushMs: 5, joinTimeoutMs: 3000 }).then(track);
    const notesB: LiveNotice[] = [];
    B.on("notice", (n) => notesB.push(n));
    await until(() => notesA.some((n) => n.kind === "version") && notesB.some((n) => n.kind === "version"));
    expect(notesA.find((n) => n.kind === "version")).toMatchObject({ peer: { name: "Petr", ver: "test-novější" } });
    expect(notesB.find((n) => n.kind === "version")).toMatchObject({ peer: { name: "Jana", ver: "test" } });
    // jen jednou na účastníka (presence se opakuje)
    A.setEph({ tab: "t1" });
    await sleep(200);
    expect(notesA.filter((n) => n.kind === "version")).toHaveLength(1);
  });

  it("šifrování: po drátě jde jen šifrový text – žádný název dílu, jméno účastníka ani kód", async () => {
    const hub = new MemoryHub();
    const wire: string[] = [];
    const orig = hub.deliver.bind(hub);
    hub.deliver = (from, msg: WireMsg) => (wire.push(JSON.stringify(msg)), orig(from, msg));
    const sync = hub.syncPresence.bind(hub);
    const pres: string[] = [];
    hub.syncPresence = (topic) => {
      sync(topic);
      pres.push(topic);
    };
    const A = await host(hub.client("A"), "Jana Tajná");
    A.setLocal(ws([box("tajny-prvek")], "Výkres NDA 4711"));
    const inv = await A.createInvite("view");
    const B = await join(hub.client("B"), inv.code, "Petr Skrytý");
    await until(() => !!docOf(B));
    await A.flush();
    B.setEph({ cur: { s: [0.5, 0.5] }, tab: "t1" });
    await sleep(100);
    const all = wire.join("\n");
    expect(wire.length).toBeGreaterThan(3);
    for (const secret of ["NDA 4711", "tajny-prvek", "Jana Tajná", "Petr Skrytý", inv.code, "ocel"]) expect(all).not.toContain(secret);
    // presence: jen šifrovaná data
    const metas = JSON.stringify(A.peers().length ? (hub as unknown as { rooms: Map<string, Set<{ meta: unknown }>> }).rooms : {});
    void metas;
    const rooms = (hub as unknown as { rooms: Map<string, Set<{ meta: unknown }>> }).rooms;
    const metaText = JSON.stringify([...rooms.values()].flatMap((s) => [...s].map((r) => r.meta)));
    expect(metaText).not.toContain("Jana Tajná");
    expect(metaText).not.toContain("Petr Skrytý");
    expect(metaText).toMatch(/"d":"[A-Za-z0-9_-]{40,}"/);
  });

  it("L9 podpisy: nahlížející nezapíše ani podvrženou zprávou; konec relace podvrhnout nejde", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    const vi = await A.createInvite("view");
    const ei = await A.createInvite("edit");
    const V = await join(hub.client("V"), vi.code, "Viktor");
    const E = await join(hub.client("E"), ei.code, "Eva");
    await until(() => !!docOf(V) && !!docOf(E));
    const notices: LiveNotice[] = [];
    A.on("notice", (n) => notices.push(n));
    let endedE: LiveEndWhy | null = null;
    E.on("ended", (w) => (endedE = w));
    // 1) běžná cesta: nahlížející nic neodešle (nemá klíč zápisu), jen dostane upozornění
    const ro: LiveNotice[] = [];
    V.on("notice", (n) => ro.push(n));
    V.setLocal(ws([box("b1"), box("vetrelec")]));
    await V.flush();
    expect(ro.some((n) => n.kind === "readonly")).toBe(true);
    // 2) podvržená dávka změn podepsaná vlastním klíčem
    const bad = { n: 99, b: { t: Date.now() + 1e9, a: V.me, ops: [["s", "tabs\u001f\u001et1\u001fdoc\u001fname", "HACK"]] } };
    await V.forgeForTest("op", bad);
    // 3) podvržený snímek a podvržený konec relace
    await V.forgeForTest("sn", { regs: [["tabs\u001f\u001et1\u001fdoc\u001fname", "s", "HACK", Date.now() + 1e9, V.me]], n: 1 });
    await V.forgeForTest("en", {});
    await sleep(200);
    expect(docOf(A)?.name).toBe("Díl");
    expect(docOf(E)?.name).toBe("Díl");
    expect(docOf(A)?.features.map((f: { id: string }) => f.id)).toEqual(["b1"]);
    expect(A.stats.forged).toBeGreaterThanOrEqual(3);
    expect(E.stats.forged).toBeGreaterThanOrEqual(3);
    expect(notices.some((n) => n.kind === "forged")).toBe(true);
    expect(endedE).toBeNull();
    expect(E.ended).toBe(false);
    // upravující podepisuje skutečným klíčem zápisu → přijato
    E.setLocal({ tabs: [{ ...(E.workspace() as ReturnType<typeof ws>).tabs[0], doc: { ...docOf(E), name: "Eva" } }] });
    await until(() => docOf(A)?.name === "Eva" && docOf(V)?.name === "Eva");
  });

  it("pozvánky: zneplatnění odpojí jen ty, kdo s ní přišli; znovu se s ní nikdo nepřipojí; nová epocha a klíče", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    const vi = await A.createInvite("view");
    const ei = await A.createInvite("edit");
    const V = await join(hub.client("V"), vi.code, "Viktor");
    const E = await join(hub.client("E"), ei.code, "Eva");
    await until(() => !!docOf(V) && !!docOf(E));
    let vEnd: LiveEndWhy | null = null;
    V.on("ended", (w) => (vEnd = w));
    const topic0 = A.topic;
    expect(await A.revokeInvite(vi.id)).toBe(true);
    await until(() => vEnd !== null);
    expect(vEnd).toBe("revoked");
    expect(A.epoch).toBe(2);
    expect(A.topic).not.toBe(topic0);
    await until(() => E.epoch === 2);
    expect(A.invites().find((i) => i.id === vi.id)?.revoked).toBeGreaterThan(0);
    // relace běží dál: změna u A dorazí k E na novém tématu
    A.setLocal(ws([box("b1"), box("b2")]));
    await until(() => docOf(E)?.features.length === 2);
    // zneplatněný kód: nepřipojí se
    await expect(join(hub.client("V2"), vi.code, "Viktor")).rejects.toMatchObject({ reason: "revoked" });
    // zneplatnění pozvánky k úpravám: E odpojen, klíč zápisu se vymění (starý by už nepodepsal)
    let eEnd: LiveEndWhy | null = null;
    E.on("ended", (w) => (eEnd = w));
    const vi2 = await A.createInvite("view");
    const V3 = await join(hub.client("V3"), vi2.code, "Vilém");
    await until(() => docOf(V3)?.features.length === 2);
    await A.revokeInvite(ei.id);
    await until(() => eEnd !== null);
    expect(eEnd).toBe("revoked");
    await until(() => V3.epoch === 3);
    A.setLocal(ws([box("b3")]));
    await until(() => docOf(V3)?.features[0]?.id === "b3");
  });

  it("pozvánky: platnost 10 dní – po ní se nikdo nepřipojí a připojení s ní jsou odpojeni", async () => {
    let t = Date.UTC(2026, 11, 4, 10);
    const now = () => t;
    const hub = new MemoryHub();
    const A = await host(hub.client("A"), "Jana", now);
    A.setLocal(ws([box("b1")]));
    const vi = await A.createInvite("view");
    expect(vi.exp - vi.created).toBe(LIVE_INVITE_DAYS * 86_400_000);
    const V = await join(hub.client("V"), vi.code, "Viktor", now);
    await until(() => !!docOf(V));
    let vEnd: LiveEndWhy | null = null;
    V.on("ended", (w) => (vEnd = w));
    t += 9 * 86_400_000; // 9. den: platí
    A.checkExpiry();
    await sleep(50);
    expect(vEnd).toBeNull();
    t += 2 * 86_400_000; // 11. den: neplatí
    A.checkExpiry();
    await until(() => vEnd !== null);
    expect(vEnd).toBe("expired");
    await expect(join(hub.client("V2"), vi.code, "Viktor", now)).rejects.toMatchObject({ reason: "expired" });
  });

  it("nejvýš 10 účastníků naráz (8 nahlíží, 2 upravují); jedenáctý dostane „plno“", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    const vi = await A.createInvite("view");
    const ei = await A.createInvite("edit");
    const E = await join(hub.client("E"), ei.code, "Eva");
    const views: LiveSession[] = [];
    for (let i = 0; i < 8; i++) views.push(await join(hub.client(`V${i}`), vi.code, `Divák ${i + 1}`));
    await until(() => A.peers().length === LIVE_MAX_PEERS, 5000);
    await expect(join(hub.client("X"), vi.code, "Jedenáctý")).rejects.toBeInstanceOf(LiveJoinError);
    await expect(join(hub.client("X2"), vi.code, "Jedenáctý")).rejects.toMatchObject({ reason: "full" });
    // změna od upravujícího dojde všem osmi
    E.setLocal({ tabs: [{ ...(E.workspace() as ReturnType<typeof ws>).tabs[0], title: "E" }] });
    await until(() => views.every((v) => (v.workspace() as ReturnType<typeof ws>).tabs[0].title === "E"));
    // barvy rozlišené pro 10 lidí
    await until(() => new Set(A.peers().map((p) => p.color)).size === LIVE_MAX_PEERS, 5000);
  });

  it("prchavá vrstva: kurzor a záložka dojdou; tok omezený podle počtu lidí (2 → 30/s, 10 → 6/s); kamera jen sledujícímu", async () => {
    expect(ephRate(2)).toBe(30);
    expect(ephRate(10)).toBe(6);
    expect(ephRate(4)).toBe(15);
    const hub = new MemoryHub();
    let ephs = 0;
    const orig = hub.deliver.bind(hub);
    hub.deliver = (from, msg: WireMsg) => {
      if (msg.k === "ep" && from.client.name === "A") ephs++;
      orig(from, msg);
    };
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    const vi = await A.createInvite("view");
    const B = await join(hub.client("B"), vi.code, "Petr");
    await until(() => A.peers().length === 2);
    const got: unknown[] = [];
    B.on("eph", (id, e) => id === A.me && got.push(e));
    ephs = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 1000) {
      A.setEph({ cur: { s: [Math.random(), Math.random()] }, tab: "t1", cam: { dir: [0, 0, 1] } });
      await sleep(2);
    }
    await sleep(100);
    expect(ephs).toBeLessThanOrEqual(33);
    expect(ephs).toBeGreaterThanOrEqual(15);
    const last = got[got.length - 1] as { tab: string; cam?: unknown };
    expect(last.tab).toBe("t1");
    expect(last.cam).toBeUndefined(); // nikdo nesleduje → kamera se neposílá
    B.setEph({ follow: A.me });
    await until(() => A.wantsCam());
    A.setEph({ cam: { dir: [1, 0, 0] } });
    await until(() => !!(got[got.length - 1] as { cam?: unknown }).cam);
  });

  for (const net of [
    { name: "zpoždění 200 ms", delay: 200, jitter: 30 },
    { name: "zpoždění 1 s", delay: 1000, jitter: 100 },
    { name: "ztráty 5 %", delay: 20, loss: 0.05 },
  ])
    it(`síť: ${net.name} – po sérii změn se stavy shodnou`, { timeout: 60_000 }, async () => {
      const hub = new MemoryHub({ ...net, presenceDelay: 100 }, 42);
      const A = await host(hub.client("A"));
      A.setLocal(ws([box("b1")]));
      const vi = await A.createInvite("view");
      const ei = await A.createInvite("edit");
      const B = await join(hub.client("B"), vi.code, "Petr");
      const C = await join(hub.client("C"), ei.code, "Eva");
      await until(() => !!docOf(B) && !!docOf(C), 15_000);
      let f = [box("b1")];
      for (let i = 0; i < 40; i++) {
        f = i % 3 === 0 ? [...f, box(`n${i}`)] : f.map((x, j) => (j === 0 ? { ...x, size: [i, 20, 10] } : x));
        A.setLocal(ws(f));
        await sleep(15);
      }
      await A.flush();
      const t0 = Date.now();
      await until(() => JSON.stringify(B.workspace()) === JSON.stringify(A.workspace()) && JSON.stringify(C.workspace()) === JSON.stringify(A.workspace()), 30_000, 20);
      console.log(`# ${net.name}: shoda za ${Date.now() - t0} ms po poslední změně; ztraceno ${hub.stats.lost} z ${hub.stats.sent}, díry ${B.stats.gaps + C.stats.gaps}, dorovnání ${B.stats.snapshots + C.stats.snapshots}`);
    });

  it("výpadek 30 s: nahlížející offline, zakladatel mezitím upravuje → po obnovení dorovnáno", { timeout: 90_000 }, async () => {
    const hub = new MemoryHub({ delay: 10 });
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    const vi = await A.createInvite("view");
    const tb = hub.client("B");
    const B = await join(tb, vi.code, "Petr");
    await until(() => !!docOf(B));
    const states: string[] = [];
    B.on("state", (s) => states.push(s));
    tb.setOnline(false);
    for (let i = 0; i < 6; i++) {
      A.setLocal(ws([box("b1", [i, 1, 1]), ...Array.from({ length: i }, (_, j) => box(`x${j}`))]));
      await sleep(5000);
    }
    expect(docOf(B)?.features.length).toBe(1);
    tb.setOnline(true);
    const ms = await until(() => JSON.stringify(B.workspace()) === JSON.stringify(A.workspace()), 10_000);
    console.log(`# výpadek 30 s: dorovnáno ${ms} ms po obnovení spojení (stavy ${states.join(" → ")})`);
    expect(states).toContain("connecting");
    expect(states[states.length - 1]).toBe("online");
  });

  it("zakladatel ukončí relaci všem; účastník odejde – ostatní pokračují", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    const vi = await A.createInvite("view");
    const B = await join(hub.client("B"), vi.code, "Petr");
    const C = await join(hub.client("C"), vi.code, "Pavel");
    await until(() => A.peers().length === 3);
    await C.leave();
    await until(() => A.peers().length === 2);
    let bEnd: LiveEndWhy | null = null;
    B.on("ended", (w) => (bEnd = w));
    await A.end();
    await until(() => bEnd !== null);
    expect(bEnd).toBe("ended");
    // místní kopie zůstává
    expect(docOf(B)?.features[0].id).toBe("b1");
  });

  it("obnovení zakladatele po F5: uložený stav, stejné pozvánky, plocha rozeslána znovu celá", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1"), box("b2")]));
    const vi = await A.createInvite("view");
    const B = await join(hub.client("B"), vi.code, "Petr");
    await until(() => docOf(B)?.features.length === 2);
    const saved = A.saveHost()!;
    expect(saved.invites[0].code).toBe(vi.code);
    // „F5“: stará karta zmizí bez rozloučení, nová obnoví relaci a má dokument jen s b2
    (A as unknown as { finish: (w: string) => void }).finish("left");
    const A2 = track(await LiveSession.resume(JSON.parse(JSON.stringify(saved)), { transport: hub.client("A2"), name: "Jana", ver: "test", flushMs: 5 }));
    A2.setLocal(ws([box("b2")]));
    await until(() => docOf(B)?.features.length === 1);
    expect(docOf(B)?.features[0].id).toBe("b2");
    // pozvánka platí dál
    const C = await join(hub.client("C"), vi.code, "Pavel");
    await until(() => docOf(C)?.features[0]?.id === "b2");
  });

  it("L5: řídicí zprávy (vyžádat, předat, převzít, ukázat prstem) dojdou všem; jsou šifrované", async () => {
    const hub = new MemoryHub();
    const wire: string[] = [];
    const A = await host(hub.client("A"));
    const iv = await A.createInvite("view");
    const ie = await A.createInvite("edit");
    const B = await join(hub.client("B"), iv.code, "Petr");
    const C = await join(hub.client("C"), ie.code, "Eva");
    await until(() => A.peers().length === 3 && B.peers().length === 3 && C.peers().length === 3);
    const got: { at: string; from: string; c: unknown }[] = [];
    for (const [n, s] of [["A", A], ["B", B], ["C", C]] as const) s.on("control", (from, c) => got.push({ at: n, from, c }));
    const tap = hub.client("spy");
    const room = await tap.join(A.topic, "spy");
    room.onMessage((m: WireMsg) => wire.push(JSON.stringify(m)));
    B.control({ t: "ask", to: A.me });
    A.control({ t: "give", to: B.me });
    C.control({ t: "take" });
    A.control({ t: "pt", p: [1, 2, 3], s: [0.5, 0.25], tab: "t1" });
    await until(() => got.length >= 8);
    expect(got.filter((g) => g.at === "A").map((g) => (g.c as { t: string }).t).sort()).toEqual(["ask", "take"]);
    expect(got.find((g) => g.at === "B" && (g.c as { t: string }).t === "give")).toMatchObject({ from: A.me, c: { to: B.me } });
    expect(got.find((g) => g.at === "C" && (g.c as { t: string }).t === "pt")).toMatchObject({ c: { p: [1, 2, 3], s: [0.5, 0.25], tab: "t1" } });
    // po drátě žádný text řídicí zprávy
    // hledá se slovo v uvozovkách JSON: samotné „ask“ se v náhodném šifrovaném textu (base64) občas objeví samo
    expect(wire.join("")).not.toMatch(/"give\\?"/);
    expect(wire.join("")).not.toMatch(/"ask\\?"/);
    await room.leave();
  });

  it("L9: zakladatel odebere účastníka – jen podepsaná zpráva platí; jeho pozvánka se zneplatní a nahradí", async () => {
    const hub = new MemoryHub();
    const A = await host(hub.client("A"));
    A.setLocal(ws([box("b1")]));
    await A.flush();
    const ie = await A.createInvite("edit");
    const iv = await A.createInvite("view");
    const B = await join(hub.client("B"), ie.code, "Petr");
    const C = await join(hub.client("C"), iv.code, "Eva");
    const D = await join(hub.client("D"), iv.code, "Pavel");
    await until(() => A.peers().length === 4 && B.peers().length === 4 && C.hasState && D.hasState);
    await until(() => A.peers().every((p) => p.me || !!p.inv));
    const endB: LiveEndWhy[] = [];
    const endC: LiveEndWhy[] = [];
    B.on("ended", (w) => endB.push(w));
    C.on("ended", (w) => endC.push(w));
    // upravující podvrhne odebrání nahlížejícího – zahodí se (podpis zakladatele chybí)
    await B.forgeForTest("rm", { id: C.me });
    await sleep(150);
    expect(C.ended).toBe(false);
    // zakladatel odebere C (pozvánku sdílí i D → zneplatní se a nahradí; D zůstane připojený s kódem náhradní – L9)
    const r1 = await A.removePeer(C.me);
    expect(r1.ok).toBe(true);
    expect(r1.revoked).toEqual([iv.id]);
    expect(r1.replaced.map((i) => i.role)).toEqual(["view"]);
    await until(() => D.inviteCode === r1.replaced[0].code);
    await until(() => C.ended);
    expect(endC).toEqual(["removed"]);
    await until(() => !A.peers().some((p) => p.name === "Eva") && !D.peers().some((p) => p.name === "Eva"));
    expect(D.ended).toBe(false);
    // odebrání B (jediný s pozvánkou k úpravám) → pozvánka zneplatněna, nová epocha; D pokračuje
    const e0 = A.epoch;
    const r2 = await A.removePeer(B.me);
    expect(r2.ok).toBe(true);
    expect(r2.revoked).toEqual([ie.id]);
    await until(() => B.ended);
    expect(endB[0]).toBe("removed");
    expect(A.epoch).toBe(e0 + 1);
    expect(A.invites().find((i) => i.id === ie.id)?.revoked).toBeTruthy();
    expect(A.invites().find((i) => i.id === ie.id)?.why).toBe("removed");
    await until(() => D.epoch === A.epoch);
    A.setLocal(ws([box("b1", [5, 5, 5])]));
    await until(() => (docOf(D)?.features[0] as { size: number[] } | undefined)?.size[0] === 5);
    await expect(join(hub.client("B2"), ie.code, "Petr znovu")).rejects.toMatchObject({ reason: "revoked" });
  });
});
