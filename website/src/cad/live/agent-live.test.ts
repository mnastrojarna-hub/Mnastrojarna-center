// L5 (K13): agent jako pojmenovaný účastník – připojení pozvánkou, dokument záložky, změny po každé operaci (CLI --live).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { liveAttach } from "../cli/live-run";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { ReportBuilder } from "../engine/protocol";
import type { CadDoc } from "../types";
import { LiveAgent } from "./agent-live";
import { setLiveKdfIterations } from "./crypto";
import { liveUrl } from "./link";
import { LiveSession } from "./session";
import { MemoryHub } from "./transport";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 8000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(10);
  }
}
const part = (name: string, features: unknown[]) => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features }) as unknown as CadDoc;
const box = (id: string, x = 40) => ({ id, name: `Kvádr ${id}`, type: "box", size: [x, 20, 10], position: [0, 0, 0], mode: "new" });
type W = { tabs: { id: string; title: string; doc?: CadDoc }[] };
const docOf = (s: LiveSession, id: string) => (s.workspace() as W).tabs.find((t) => t.id === id)?.doc as unknown as { features: { id: string; size: number[] }[] } | undefined;

async function setup() {
  const hub = new MemoryHub({ delay: 5 });
  const A = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ver: "t", flushMs: 5 });
  A.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Deska", doc: part("Deska", [box("b1")]) }, { id: "t2", kind: "part", title: "Hřídel", doc: part("Hřídel", [box("h1")]) }] });
  A.setEph({ tab: "t2" });
  const ed = await A.createInvite("edit");
  const vw = await A.createInvite("view");
  return { hub, A, ed, vw };
}

describe("L5: agent v živé relaci", () => {
  it("připojí se odkazem jako „Robot“, vybere záložku zakladatele, změnu vidí ostatní; zakladatel ho vidí jménem", async () => {
    const { hub, A, ed } = await setup();
    const ag = await LiveAgent.connect(liveUrl(ed.code, "https://mnastrojarna.cz/cad"), { transport: hub.client("R"), name: "Robot", ver: "t", flushMs: 5 });
    expect(ag.canWrite).toBe(true);
    await until(() => A.peers().some((p) => p.name === "Robot" && p.role === "edit"));
    await until(() => ag.pickTab()?.id === "t2"); // zakladatel je na záložce Hřídel
    expect(ag.pickTab("desk")?.id).toBe("t1");
    const d = ag.doc("t1")!;
    expect(ag.publish("t1", d)).toBe(false); // beze změny nic
    expect(ag.publish("t1", { ...d, features: [box("b1", 55), box("b2")] } as unknown as CadDoc)).toBe(true);
    await until(() => docOf(A, "t1")?.features.length === 2);
    expect(docOf(A, "t1")?.features[0].size[0]).toBe(55);
    expect(ag.statusText()).toMatch(/role=edit .*účastníci=2 .*Robot.* = já/);
    await ag.finish();
    await until(() => A.peers().length === 1);
    await A.end();
  });

  it("pozvánka k nahlížení: agent čte, nic nepošle; neplatný kód = notfound", async () => {
    const { hub, A, vw } = await setup();
    const ag = await LiveAgent.connect(vw.code, { transport: hub.client("R"), name: "Čtenář", ver: "t" });
    expect(ag.canWrite).toBe(false);
    expect(ag.publish("t1", part("X", []))).toBe(false);
    await ag.finish();
    await expect(LiveAgent.connect("nesmysl", { transport: hub.client("Q"), name: "Q" })).rejects.toMatchObject({ reason: "notfound" });
    await A.end();
  });

  it("CLI --live: dokument záložky v pracovním prostoru běhu, po každé operaci změna ven, protokol live.joined / live.left", async () => {
    const { hub, A, ed } = await setup();
    const ws = new MemoryWorkspace();
    const rb = new ReportBuilder({ lang: "cs", lines: 3 });
    const lr = await liveAttach({ link: ed.code, name: "Agent", tab: "Deska" }, ws, rb, { transport: hub.client("R") });
    expect(lr.tabId).toBe("t1");
    expect((ws.present() as unknown as { name: string }).name).toBe("Deska");
    expect(rb.entries.find((e) => e.code === "live.joined")?.text).toMatch(/Agent.*upravuje.*Deska/);
    // „operace“ skriptu: změna dokumentu → sync po opEnd
    ws.commit({ ...ws.present(), features: [...(ws.present().features as unknown[]), box("b9")] } as unknown as CadDoc);
    expect(lr.sync()).toBe(true);
    expect(lr.sync()).toBe(false); // beze změny nic
    await until(() => docOf(A, "t1")?.features.some((f) => f.id === "b9") === true);
    ws.commit({ ...ws.present(), features: [box("b1", 70)] } as unknown as CadDoc);
    lr.sync();
    await until(() => docOf(A, "t1")?.features.length === 1 && docOf(A, "t1")?.features[0].size[0] === 70);
    await lr.finish();
    expect(rb.entries.find((e) => e.code === "live.left")?.text).toMatch(/odesláno změn 2/);
    await until(() => A.peers().length === 1);
    // neplatná záložka → chyba s důvodem
    await expect(liveAttach({ link: ed.code, name: "Agent", tab: "Neexistuje" }, new MemoryWorkspace(), rb, { transport: hub.client("R2") })).rejects.toThrow(/Neexistuje/);
    await A.end();
  });
});
