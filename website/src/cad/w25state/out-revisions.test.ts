/**
 * Vlna 25 kolo 4, stopa state – A13 bod 4: výstupy bez „ (2)“, „ (3)“.
 *  - v jednom běhu jeden soubor na název (file-sink.test.ts), závěr běhu zapíše PDF/STEP pod názvem ze skriptu (runAliasSink);
 *  - mezi běhy: táž revize přepíše (ℹ out.replaced), jiná revize – základní název nese nový soubor, starý se přejmenuje
 *    na „<název> (stará revize r-…)<přípona>“ (ℹ out.superseded) a evidence `.mncad-out.json` to zapíše;
 *  - odložený soubor po přerušeném běhu se příště přejmenuje (recoverPrev).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { memoryFileSink, type OutFile, type OutWrite } from "../engine/host";
import { CliFileSink } from "../cli/file-sink";
import { runAliasSink } from "../cli/out-dedupe";
import { OUT_MANIFEST, readManifest, staleName } from "../cli/out-revisions";

let tmp: string;
beforeAll(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-rev-")));
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const enc = (s: string) => new TextEncoder().encode(s);
const w = (sink: CliFileSink, name: string, data: string, format = "step") => sink.write({ name, mime: "x", data: enc(data), doc: "Deska", format });
const ls = (d: string) => fs.readdirSync(d).filter((f) => !f.startsWith(".")).sort();

describe("výstupy mezi běhy: přepsání / stará revize, bez „ (2)“", () => {
  it("táž revize → přepsáno, žádná kopie; jiná revize → základní název = nový, starý „(stará revize r-…)“", async () => {
    const out = path.join(tmp, "o1");
    const run = async (data: string, rev: string) => {
      const s = CliFileSink.create(out);
      await w(s, "Deska.step", data);
      await w(s, "Deska.pdf", data + "-pdf", "pdf");
      s.settle(() => rev);
      return s;
    };
    const r1 = await run("A", "r·aaaaaa");
    expect(r1.replaced).toEqual([]);
    expect(r1.superseded).toEqual([]);
    const r2 = await run("A2", "r·aaaaaa");
    expect(r2.replaced.map((x) => x.name).sort()).toEqual(["Deska.pdf", "Deska.step"]);
    expect(ls(out)).toEqual(["Deska.pdf", "Deska.step"]);
    expect(fs.readFileSync(path.join(out, "Deska.step"), "utf8")).toBe("A2");
    const r3 = await run("B", "r·bbbbbb");
    expect(r3.superseded.map((x) => [x.name, x.to, x.rev, x.newRev])).toEqual([
      ["Deska.step", "Deska (stará revize r-aaaaaa).step", "r·aaaaaa", "r·bbbbbb"],
      ["Deska.pdf", "Deska (stará revize r-aaaaaa).pdf", "r·aaaaaa", "r·bbbbbb"],
    ]);
    expect(ls(out)).toEqual(["Deska (stará revize r-aaaaaa).pdf", "Deska (stará revize r-aaaaaa).step", "Deska.pdf", "Deska.step"]);
    expect(fs.readFileSync(path.join(out, "Deska.step"), "utf8")).toBe("B");
    expect(fs.readFileSync(path.join(out, "Deska (stará revize r-aaaaaa).step"), "utf8")).toBe("A2");
    const man = readManifest(out);
    expect(man["Deska.step"].rev).toBe("r·bbbbbb");
    expect(man["Deska (stará revize r-aaaaaa).step"]).toMatchObject({ rev: "r·aaaaaa", superseded: true });
    expect(ls(out).some((f) => / \(\d+\)\./.test(f))).toBe(false);
  });

  it("bez evidence: stejný obsah = přepsáno, jiný = „(stará revize neznámá)“", async () => {
    const out = path.join(tmp, "o2");
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, "Deska.step"), "same");
    fs.writeFileSync(path.join(out, "Jiny.step"), "old");
    const s = CliFileSink.create(out);
    await w(s, "Deska.step", "same");
    await w(s, "Jiny.step", "new");
    s.settle(() => null);
    expect(s.replaced.map((x) => x.name)).toEqual(["Deska.step"]);
    expect(s.superseded.map((x) => x.to)).toEqual(["Jiny (stará revize neznámá).step"]);
    expect(ls(out)).toEqual(["Deska.step", "Jiny (stará revize neznámá).step", "Jiny.step"]);
    expect(fs.existsSync(path.join(out, OUT_MANIFEST))).toBe(true);
  });

  it("odložený soubor přerušeného běhu se při dalším založení přejmenuje (žádný skrytý zbytek)", () => {
    const out = path.join(tmp, "o3");
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, ".Deska.step.prev-123-abc"), "lost");
    const s = CliFileSink.create(out);
    expect(s.superseded.map((x) => x.to)).toEqual(["Deska (stará revize neznámá).step"]);
    expect(fs.readdirSync(out).filter((f) => f.includes(".prev-"))).toEqual([]);
    expect(staleName(out, "Deska.step", null)).toBe("Deska (stará revize neznámá) (2).step");
  });
});

describe("závěr běhu zapíše týž výstup pod názvem ze skriptu (runAliasSink) a paměťový výstup nahrazuje", () => {
  it("jediné PDF dokumentu ze skriptu → závěr přepíše ho; dvě PDF (sady) → beze změny; jiný dokument → beze změny", async () => {
    const files = memoryFileSink({ replace: true });
    const pdf = (name: string, doc = "Deska", data = "p"): OutWrite => ({ name, mime: "application/pdf", data: enc(data), doc, format: "pdf" });
    await files.write(pdf("Deska_vykres.pdf", "Deska", "1"));
    const written = (): readonly OutFile[] => [...files.files.values()].map((f) => f.file);
    const alias = runAliasSink(files, written);
    const f = await alias.write(pdf("Deska výkres.pdf", "Deska", "2"));
    expect(f.name).toBe("Deska_vykres.pdf");
    expect([...files.files.keys()]).toEqual(["Deska_vykres.pdf"]);
    expect(new TextDecoder().decode(files.files.get("Deska_vykres.pdf")!.data)).toBe("2");
    const g = await alias.write(pdf("Jiny výkres.pdf", "Jiny"));
    expect(g.name).toBe("Jiny výkres.pdf");
    await files.write(pdf("Deska_sada2.pdf"));
    const h = await alias.write(pdf("Deska výkres.pdf"));
    expect(h.name).toBe("Deska výkres.pdf");
    const t = await alias.write({ name: "x.txt", mime: "t", data: enc("t"), doc: "Deska", format: "txt" });
    expect(t.name).toBe("x.txt");
  });
  it("memoryFileSink({ replace: true }) bez „ (2)“, výchozí chování beze změny", async () => {
    const r = memoryFileSink({ replace: true });
    const d = memoryFileSink();
    for (const s of [r, d]) for (const x of ["a", "b"]) await s.write({ name: "Deska.step", mime: "x", data: enc(x), doc: "Deska", format: "step" });
    expect([...r.files.keys()]).toEqual(["Deska.step"]);
    expect([...d.files.keys()]).toEqual(["Deska.step", "Deska (2).step"]);
  });
});
