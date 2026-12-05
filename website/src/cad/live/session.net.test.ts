// Vlna 24 kolo 5 (K13, L0): měření proti SKUTEČNÉMU projektu Supabase (Broadcast + Presence) – jen s LIVE_NET=1:
//   LIVE_NET=1 npx vitest run src/cad/live/session.net.test.ts
// Zpoždění = od místní změny (setLocal) po použití změny u příjemce; všichni v jednom procesu → tytéž hodiny.
import { describe, expect, it } from "vitest";
import { LiveSession } from "./session";
import { SupabaseTransport } from "./transport";

const run = !!process.env.LIVE_NET;
const box = (id: string, size = [40, 20, 10]) => ({ id, name: `Kvádr ${id}`, type: "box", size, position: [0, 0, 0], mode: "new" });
const ws = (features: { id: string }[]) => ({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: { app: "mnastrojarna-cad", version: 2, name: "Díl", material: "ocel", features } }] });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 15_000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(5);
  }
}
const q = (a: number[], p: number) => {
  const s = [...a].sort((x, y) => x - y);
  return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]);
};
const sizeOf = (s: LiveSession) => ((s.workspace() as ReturnType<typeof ws> | undefined)?.tabs?.[0]?.doc.features[0] as { size: number[] } | undefined)?.size[0];

describe.skipIf(!run)("živá relace přes Supabase Realtime (skutečná síť)", () => {
  it("2 účastníci: zpoždění potvrzené změny A → B, odezva, připojení", { timeout: 120_000 }, async () => {
    const tA = new SupabaseTransport();
    const tB = new SupabaseTransport();
    const t0 = Date.now();
    const A = await LiveSession.host({ transport: tA, name: "Jana", ver: "net" });
    A.setLocal(ws([box("b1")]));
    const inv = await A.createInvite("edit");
    const tInv = Date.now() - t0;
    const t1 = Date.now();
    const B = await LiveSession.join(inv.code, { transport: tB, name: "Petr", ver: "net" });
    await until(() => sizeOf(B) === 40);
    const tJoin = Date.now() - t1;
    const lat: number[] = [];
    for (let i = 1; i <= 30; i++) {
      const at = Date.now();
      A.setLocal(ws([box("b1", [100 + i, 20, 10])]));
      await until(() => sizeOf(B) === 100 + i);
      lat.push(Date.now() - at);
      await sleep(60);
    }
    // obráceně B → A (upravující)
    const back: number[] = [];
    for (let i = 1; i <= 10; i++) {
      const at = Date.now();
      B.setLocal(ws([box("b1", [200 + i, 20, 10])]));
      await until(() => sizeOf(A) === 200 + i);
      back.push(Date.now() - at);
      await sleep(60);
    }
    A.pongs = [];
    for (let i = 0; i < 10; i++) {
      A.ping();
      await sleep(150);
    }
    await until(() => A.pongs.length >= 10);
    console.log(`# Supabase 2 účastníci: pozvánka ${tInv} ms (vč. PBKDF2 1,2 M), připojení + celý stav ${tJoin} ms`);
    console.log(`# změna A→B (vč. sloučení 30 ms, šifrování, podpisu): min ${q(lat, 0)} medián ${q(lat, 0.5)} p90 ${q(lat, 0.9)} max ${q(lat, 1)} ms`);
    console.log(`# změna B→A: medián ${q(back, 0.5)} p90 ${q(back, 0.9)} ms; odezva tam a zpět medián ${q(A.pongs, 0.5)} ms`);
    expect(q(lat, 0.5)).toBeLessThan(300);
    await B.leave();
    await A.end();
    tA.close();
    tB.close();
  });

  it("10 účastníků (2 upravují, 8 nahlíží): zpoždění ke všem", { timeout: 180_000 }, async () => {
    const ts = Array.from({ length: 10 }, () => new SupabaseTransport());
    const A = await LiveSession.host({ transport: ts[0], name: "Jana", ver: "net" });
    A.setLocal(ws([box("b1")]));
    const ei = await A.createInvite("edit");
    const vi = await A.createInvite("view");
    const E = await LiveSession.join(ei.code, { transport: ts[1], name: "Eva", ver: "net" });
    const views: LiveSession[] = [];
    for (let i = 0; i < 8; i++) views.push(await LiveSession.join(vi.code, { transport: ts[2 + i], name: `Divák ${i + 1}`, ver: "net" }));
    const all = [E, ...views];
    await until(() => all.every((s) => sizeOf(s) === 40), 30_000);
    await until(() => A.peers().length === 10, 30_000);
    const lat: number[] = [];
    const worst: number[] = [];
    for (let i = 1; i <= 15; i++) {
      const at = Date.now();
      const src = i % 2 ? A : E;
      src.setLocal(ws([box("b1", [300 + i, 20, 10])]));
      const rest = [A, ...all].filter((s) => s !== src);
      const seen = new Map<LiveSession, number>();
      await until(() => {
        for (const s of rest) if (!seen.has(s) && sizeOf(s) === 300 + i) seen.set(s, Date.now() - at);
        return seen.size === rest.length;
      });
      lat.push(...seen.values());
      worst.push(Math.max(...seen.values()));
      // prchavá vrstva všech (kurzor) během měření
      for (const s of all) s.setEph({ cur: { s: [Math.random(), Math.random()] } });
      await sleep(120);
    }
    console.log(`# Supabase 10 účastníků: změna ke každému medián ${q(lat, 0.5)} p90 ${q(lat, 0.9)} max ${q(lat, 1)} ms; nejpomalejší z 9 medián ${q(worst, 0.5)} ms`);
    expect(q(lat, 0.5)).toBeLessThan(300);
    for (const s of all) await s.leave();
    await A.end();
    for (const t of ts) t.close();
  });

  // L5: agent z CLI jako pojmenovaný účastník – jen s MNCAD_CLI=<cesta k mncad.mjs> (node scripts/cad-cli-build.mjs --out …)
  it.skipIf(!process.env.MNCAD_CLI)("CLI mncad run --live: agent „Robot“ se připojí, změní model, ostatní to vidí živě", { timeout: 180_000 }, async () => {
    const { spawn } = await import("node:child_process");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const tA = new SupabaseTransport();
    const A = await LiveSession.host({ transport: tA, name: "Jana", ver: "net" });
    A.setLocal(ws([box("b1")]));
    const inv = await A.createInvite("edit");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-live-"));
    fs.writeFileSync(path.join(dir, "s.txt"), "válec 10 30 v 0 0 10\nválec 6 40 v 10 0 10\n");
    let sawRobot = false;
    const off = A.on("peers", (ps) => {
      if (ps.some((p) => p.name === "Robot" && p.role === "edit")) sawRobot = true;
    });
    const t0 = Date.now();
    const out = await new Promise<{ code: number | null; text: string }>((resolve) => {
      const ch = spawn(process.execPath, [process.env.MNCAD_CLI!, "run", path.join(dir, "s.txt"), "--live", inv.code, "--live-name", "Robot", "--formats", "none", "--full"], { cwd: dir });
      let text = "";
      ch.stdout.on("data", (b) => (text += b));
      ch.stderr.on("data", (b) => (text += b));
      ch.on("close", (code) => resolve({ code, text }));
    });
    const ms = Date.now() - t0;
    console.log(`# CLI --live: ${ms} ms, kód ${out.code}\n${out.text.split("\n").filter((l) => /live|živě|Σ|✗/.test(l)).join("\n")}`);
    expect(out.code).toBe(0);
    expect(out.text).toMatch(/živě: připojeno jako „Robot“/);
    expect(out.text).toMatch(/odesláno změn [2-9]/); // po každé operaci (2 válce)
    await until(() => ((A.workspace() as ReturnType<typeof ws>).tabs[0].doc.features.length === 3), 20_000);
    expect(sawRobot).toBe(true);
    await until(() => A.peers().length === 1, 20_000);
    off();
    await A.end();
    tA.close();
  });
});
