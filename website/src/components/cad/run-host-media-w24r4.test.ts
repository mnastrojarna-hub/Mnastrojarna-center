/**
 * POH-media (vlna 24, kolo 4): soubor snímků PNG / videa WebM z `pohyb export` ukládá panel Pohyb až po zápisu dokumentu
 * běhu – běh v aplikaci na něj počká a zapíše ho do SVÉHO protokolu (záznam motion.export se snímky a SHA-256, files[], řádek F).
 */
import { describe, expect, it } from "vitest";
import { ReportBuilder } from "@/cad/engine/protocol";
import { formatRun } from "@/cad/engine/run-protocol";
import { codeDef } from "@/cad/engine/codes";
import { mediaIntoRun, motionMediaDone, nextMotionMedia, runAwaitsMedia, type MotionMedia } from "./run-host";

const report = () => {
  const rb = new ReportBuilder({ lang: "cs", lines: 2 });
  rb.code("motion.conflict", { line: 1, text: "pokus" }); // jakýkoli záznam běhu před exportem
  return { ...rb.finish({ docs: [{ ref: "m", name: "Sestava A", kind: "assembly", main: true }], files: [] }), console: "✓ L2 pohyb export webm" };
};
const SHA = "ab".repeat(32);
const done: MotionMedia = { ok: true, kind: "webm", file: "Sestava A-pohyb.webm", bytes: 12345, sha256: SHA, frames: 2, seconds: 0.5, text: `✓ Video WebM · soubor Sestava A-pohyb.webm (12345 B, 2 snímků, SHA-256 ${SHA})` };

describe("POH-media: soubor exportu snímků / videa v protokolu běhu", () => {
  it("kód motion.export je v registru", () => {
    expect(codeDef("motion.export")?.level).toBe("note");
  });

  it("hotový export: záznam se snímky a SHA-256, files[] a řádek F; JSON i text konzole", () => {
    const r = report();
    const ok0 = r.counts.ok;
    mediaIntoRun(r, done, 180, "m");
    expect(r.files).toEqual([{ name: "Sestava A-pohyb.webm", format: "webm", bytes: 12345, sha256: SHA, doc: "m" }]);
    const e = r.entries.find((x) => x.code === "motion.export")!;
    expect(e.level).toBe("ok");
    expect(e.data).toEqual({ file: "Sestava A-pohyb.webm", bytes: 12345, sha256: SHA, frames: 2, seconds: 0.5 });
    expect(r.counts.ok).toBe(ok0 + 1);
    expect(r.console).toMatch(/\n✓ Video WebM · soubor Sestava A-pohyb\.webm \(12345 B, 2 snímků/);
    const short = formatRun(r, { protocol: "short" });
    expect(short).toMatch(/^F .*Sestava A-pohyb\.webm/m);
    expect(short).toContain("12345");
    const json = JSON.parse(formatRun(r, { protocol: "json" })) as { files: { name: string; sha256: string; bytes: number }[]; entries: { code?: string; data?: { frames?: number } }[] };
    expect(json.files.map((f) => [f.name, f.bytes, f.sha256])).toEqual([["Sestava A-pohyb.webm", 12345, SHA]]);
    expect(json.entries.find((x) => x.code === "motion.export")?.data?.frames).toBe(2);
  });

  it("neúspěšný export = ✗ a běh není ok, soubor ve files[] není; nedoběhl = ⚠ s odkazem na lastExport", () => {
    const r = report();
    mediaIntoRun(r, { ...done, ok: false, file: null, bytes: 0, sha256: null, text: "✗ Export snímků potřebuje 3D okno." }, 180, "m");
    expect(r.ok).toBe(false);
    expect(r.files).toEqual([]);
    expect(r.entries.find((x) => x.code === "motion.export")).toMatchObject({ level: "error", text: "Export snímků potřebuje 3D okno." });
    const t = report();
    mediaIntoRun(t, null, 180, "m");
    expect(t.entries.find((x) => x.code === "motion.export")).toMatchObject({ level: "warn" });
    expect(t.entries.find((x) => x.code === "motion.export")!.text).toMatch(/180 s.*window\.mncad\.motion\(\)\.lastExport/);
    expect(t.files).toEqual([]);
  });

  it("nextMotionMedia: dostane hotový export, vyprší, nebo skončí zrušením běhu", async () => {
    const p = nextMotionMedia(5000);
    motionMediaDone(done);
    await expect(p).resolves.toEqual(done);
    await expect(nextMotionMedia(20)).resolves.toBeNull();
    const ac = new AbortController();
    const q = nextMotionMedia(5000, ac.signal);
    ac.abort();
    await expect(q).resolves.toBeNull();
    // odběr skončil – další hotový export už nikoho nečeká (žádná výjimka)
    expect(() => motionMediaDone(done)).not.toThrow();
  });

  it("běh čekající na soubor panel nezdržuje (panel by jinak čekal na běh a běh na panel až do vypršení)", async () => {
    expect(runAwaitsMedia("r7")).toBe(false);
    const p = nextMotionMedia(5000, undefined, "r7");
    expect(runAwaitsMedia("r7")).toBe(true);
    motionMediaDone(done);
    await expect(p).resolves.toEqual(done);
    expect(runAwaitsMedia("r7")).toBe(false);
    const q = nextMotionMedia(10, undefined, "r8");
    expect(runAwaitsMedia("r8")).toBe(true);
    await q;
    expect(runAwaitsMedia("r8")).toBe(false);
  });
});
