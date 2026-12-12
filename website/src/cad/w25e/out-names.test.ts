/**
 * Vlna 25 kolo 5 (stopa job, nálezy ver4 bod 6 a cizí agent Z8d): názvy výstupů CLI.
 *  - „(stará revize ?)“ → „(stará revize neznámá)“ – otazník je v názvu souboru na Windows neplatný; žádný neplatný znak;
 *  - dokument zakázky z `mncad start` (evidence `start`) další běh nahradí bez staré kopie; znovu otevřená zakázka s revizí
 *    se odloží s číslem revize;
 *  - výstup téhož dokumentu a formátu z dřívějšího běhu pod JINÝM názvem (Deska_vykres.pdf × Deska výkres.pdf) se odloží
 *    jako stará revize – ve složce je zřetelně jen poslední platný.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CliFileSink } from "../cli/file-sink";
import { markStartFile, readManifest, staleName } from "../cli/out-revisions";

let tmp: string;
beforeAll(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-w25e-")));
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
const enc = (s: string) => new TextEncoder().encode(s);
const ls = (d: string) => fs.readdirSync(d).filter((f) => !f.startsWith(".")).sort();
const BAD = /[<>:"/\\|?*\u0000-\u001f]/;

describe("názvy výstupů napříč běhy", () => {
  it("neznámá revize: bez „?“ a bez znaků neplatných ve Windows", () => {
    const d = path.join(tmp, "n");
    fs.mkdirSync(d);
    expect(staleName(d, "Deska.mncad", null)).toBe("Deska (stará revize neznámá).mncad");
    expect(staleName(d, "Deska.step", "r·a?b:c")).toBe("Deska (stará revize r-a-b-c).step");
    for (const r of [null, "r·1a2b3c", 'x<>:"/\\|?*']) expect(staleName(d, "Deska.pdf", r)).not.toMatch(BAD);
  });

  it("dokument z mncad start se další běh nahradí bez staré kopie; znovu otevřená zakázka s revizí → stará revize s číslem", async () => {
    const d = path.join(tmp, "s");
    fs.mkdirSync(d);
    fs.writeFileSync(path.join(d, "Deska.mncad"), "start");
    markStartFile(d, path.join(d, "Deska.mncad"), "sha-start", "Deska");
    const s1 = CliFileSink.create(d);
    await s1.write({ name: "Deska.mncad", mime: "x", data: enc("run1"), doc: "Deska", format: "mncad" });
    s1.settle(() => "r·aaaaaa");
    expect(s1.superseded).toEqual([]);
    expect(s1.replaced.map((x) => x.name)).toEqual(["Deska.mncad"]);
    expect(ls(d)).toEqual(["Deska.mncad"]);
    // start --open přepíše týž soubor (zakázka do dokumentu) – revize z evidence zůstane
    fs.writeFileSync(path.join(d, "Deska.mncad"), "run1+job");
    markStartFile(d, path.join(d, "Deska.mncad"), "sha-reopen", "Deska");
    expect(readManifest(d)["Deska.mncad"]).toMatchObject({ rev: "r·aaaaaa", start: true });
    const s2 = CliFileSink.create(d);
    await s2.write({ name: "Deska.mncad", mime: "x", data: enc("run2"), doc: "Deska", format: "mncad" });
    s2.settle(() => "r·bbbbbb");
    expect(ls(d)).toEqual(["Deska (stará revize r-aaaaaa).mncad", "Deska.mncad"]);
  });

  it("PDF téhož dokumentu pod jiným názvem z dřívějšího běhu → stará revize; táž revize nebo jiný dokument zůstane", async () => {
    const d = path.join(tmp, "p");
    const pdf = (s: CliFileSink, name: string, doc = "Deska") => s.write({ name, mime: "application/pdf", data: enc(name + doc + Math.random()), doc, format: "pdf" });
    const s1 = CliFileSink.create(d);
    await pdf(s1, "Deska_vykres.pdf");
    await pdf(s1, "Jiny výkres.pdf", "Jiny");
    s1.settle(() => "r·aaaaaa");
    // táž revize, jiný název: obě platí (stejný model)
    const s2 = CliFileSink.create(d);
    await pdf(s2, "Deska výkres.pdf");
    s2.settle(() => "r·aaaaaa");
    expect(ls(d)).toEqual(["Deska výkres.pdf", "Deska_vykres.pdf", "Jiny výkres.pdf"]);
    // nová revize: starší PDF jiného názvu se odloží, druhý dokument zůstane
    const s3 = CliFileSink.create(d);
    await pdf(s3, "Deska výkres.pdf");
    s3.settle(() => "r·bbbbbb");
    expect(ls(d)).toEqual(["Deska výkres (stará revize r-aaaaaa).pdf", "Deska výkres.pdf", "Deska_vykres (stará revize r-aaaaaa).pdf", "Jiny výkres.pdf"]);
    expect(s3.superseded.map((x) => x.name).sort()).toEqual(["Deska výkres.pdf", "Deska_vykres.pdf"]);
    const man = readManifest(d);
    expect(Object.entries(man).filter(([, r]) => r.doc === "Deska" && r.format === "pdf" && !r.superseded).map(([n]) => n)).toEqual(["Deska výkres.pdf"]);
  });
});
