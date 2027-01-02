/** AU28-01 záznam každého běhu, AU28-02 stav každého souboru zvlášť */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { CliFileSink } from "../cli/file-sink";
import { formatFull, grammarKind, ReportBuilder } from "../engine/protocol";
import type { DocSummary, OutFile, RunReport } from "../engine/protocol-types";
import { runReport } from "../engine/run-protocol";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { setLang } from "../i18n";
import { mcpOverflowLines } from "../w25mcpd17/mcp-full";
import { testKit } from "../w26vykres/testkit";
import { LATEST_RUN, recordRun, RUNS_DIR, type RunRecord } from "./run-archive";

beforeEach(() => setLang("cs"));
const report = (err: boolean, text: string): RunReport => {
  const rb = new ReportBuilder({ lang: "cs", lines: 1, strict: false });
  if (err) rb.code("op.failed", { line: 1, doc: "Deska", args: [text] });
  return rb.finish({});
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "au28-"));
const latest = (d: string) => JSON.parse(fs.readFileSync(path.join(d, RUNS_DIR, LATEST_RUN), "utf8")) as RunRecord;

describe("AU28-01 plný protokol patří jen svému běhu", () => {
  it("dlouhý neúspěšný běh, pak krátký úspěšný", () => {
    const d = tmp();
    const sink = CliFileSink.create(d);
    const a = recordRun(sink, report(true, "chyba prvního běhu"), true, 1e12);
    expect(fs.readFileSync(a.full!, "utf8")).toContain("chyba prvního běhu");
    const b = recordRun(sink, report(false, ""), false, 1e12 + 5);
    expect(b.full).toBeNull();
    expect(fs.existsSync(path.join(d, "protocol-full.txt"))).toBe(false);
    expect(latest(d)).toMatchObject({ id: b.id, state: "ok", full_protocol: null });
    expect(fs.readFileSync(path.join(d, RUNS_DIR, `${a.id}.txt`), "utf8")).toContain("chyba prvního běhu");
    expect(JSON.parse(fs.readFileSync(path.join(d, RUNS_DIR, `${a.id}.json`), "utf8"))).toMatchObject({ state: "fail", full_protocol: `${a.id}.txt` });
  });
  it("MCP: totéž; protokol ze starší verze se neztratí, dva běhy v téže ms mají různá čísla, drží se 30 běhů", () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, "protocol-full.txt"), "starý\n");
    expect(mcpOverflowLines(report(false, ""), d, false)).toEqual([]);
    expect(fs.existsSync(path.join(d, "protocol-full.txt"))).toBe(false);
    expect(fs.readFileSync(path.join(d, RUNS_DIR, "starsi-protokol.txt"), "utf8")).toBe("starý\n");
    const ids = Array.from({ length: 40 }, () => recordRun(CliFileSink.create(d), report(false, ""), false, 1e12).id);
    expect(new Set(ids).size).toBe(40);
    expect(fs.readdirSync(path.join(d, RUNS_DIR)).filter((f) => /^B.*json$/.test(f)).length).toBeLessThanOrEqual(30);
  });
});

describe("AU28-02 stav každého souboru", () => {
  const file = (doc: string, o: Partial<OutFile> = {}): OutFile => ({ name: `${doc}.step`, format: "step", bytes: 10, sha256: "00", doc, run: "fail", check: { ok: true, text: "" }, ...o });
  const docs = ["A", "B", "C"].map((name) => ({ ref: name, name, kind: "part" }) as DocSummary);
  const fin = (at: (string | undefined)[], files: OutFile[], code = "op.failed") => {
    const rb = new ReportBuilder({ lang: "cs", lines: 1, strict: false });
    for (const doc of at) rb.code(code as "op.failed", { line: 1, ...(doc ? { doc } : {}), args: ["x"] });
    return rb.finish({ files, docs });
  };
  it("✗ dílu A nezakryje platný soubor dílu B; neznámé místo chyby = nic se netvrdí", () => {
    expect(fin(["A"], [file("A"), file("B"), file("C", { check: { ok: false, text: "" } })]).files.map((f) => f.own)).toEqual(["open", "ok", "fail"]);
    expect(fin([undefined], [file("B")]).files[0].own).toBeUndefined();
    expect(fin([undefined], [file("B")], "run.memory").files[0].own).toBe("ok");
  });
  it("sestava, která díl s ✗ může obsahovat, se za platnou neprohlásí", () => {
    const rb = new ReportBuilder({ lang: "cs", lines: 1, strict: false });
    rb.code("op.failed", { line: 1, doc: "A", args: ["x"] });
    expect(rb.finish({ files: [file("Celek")], docs: [...docs, { ref: "x", name: "Celek", kind: "assembly" } as DocSummary] }).files[0].own).toBeUndefined();
  });
  it("✗ zápisu patří dokumentu, do kterého řádek psal", () => {
    const ops = parseAgentText('nový díl "A"\nkvádr 1 1 1\nnový díl "B"\nkvádr 2 2 2\nzáložka 1\nkvádr 1 1 1').ops;
    const rb = new ReportBuilder({ lang: "cs", lines: 1, strict: false });
    rb.code("parse.error", { line: 4, args: ["x"] });
    expect(rb.finish({ files: [file("A"), file("B")], ops, docs }).files.map((f) => f.own)).toEqual(["ok", "open"]);
    rb.code("parse.error", { line: 6, args: ["x"] }); // záložka číslem – nejde určit
    expect(rb.finish({ files: [file("A"), file("B")], ops, docs }).files.map((f) => f.own)).toEqual([undefined, "open"]);
  });
  describe("skutečné jádro", () => {
    let kit: Awaited<ReturnType<typeof testKit>>;
    beforeAll(async () => void (kit = await testKit()), 180_000);
    it("uložit → PDF → uložit: soupis má otisk posledního obsahu (běh okna a vzdáleného pluginu)", async () => {
      const sink = memoryFileSink({ replace: true });
      const host = { kernel: kit.kernel, files: sink, inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost;
      const r = await runReport(new MemoryWorkspace(), 'nový díl "Deska"\nkvádr 20 20 5\nvýkres auto\nuložit "d.mcad"\nvýkres export pdf "d.pdf"\ndíra 5 skrz v 5 5\nuložit "d.mcad"', host);
      expect(r.files.map((f) => f.name)).toEqual(["d.mcad", "d.pdf"]);
      for (const f of r.files) expect(f.sha256).toBe(crypto.createHash("sha256").update(sink.files.get(f.name)!.data).digest("hex"));
    }, 180_000);
    it("dávka dvou dílů, PDF jednoho se odmítne", async () => {
      const text = `nový díl "Hotový"\nkvádr 20 20 5\nexport step "hotovy.step"\nnový díl "Bez kóty"\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nexport step "bez.step"\nvýkres export pdf "bez.pdf"`;
      const host = { kernel: kit.kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost;
      const r = await runReport(new MemoryWorkspace(), text, host);
      expect(r.ok).toBe(false);
      const full = formatFull(r);
      expect(full).toMatch(/^F step "hotovy\.step" \d+B check=ok run=fail own=ok/m);
      expect(full).toMatch(/^F step "bez\.step" \d+B check=ok run=fail own=open/m);
      expect(full).toMatch(/^F pdf "bez\.pdf" 0B written=no at=L10 why=drawing\.dims-incomplete$/m);
      expect(r.unwritten).toMatchObject([{ name: "bez.pdf", doc: "Bez kóty", line: 10 }]);
      for (const l of full.split("\n").filter((x) => x.startsWith("F "))) expect(grammarKind(l)).toBe("file");
      expect(parseAgentText(text).errors).toEqual([]);
    }, 180_000);
  });
});
