/**
 * Vlna 25 (VS-2, VS-7): `mcad start` založí dokument se zakázkou (cli/start.ts) a vrátí pravidla, otisky a text kapitol;
 * `mcad help` začíná pravidlem, odkazem a „začni: zakázka začít“. Dokument se zakázkou otevře engine a deník pokračuje.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { AGENT_RULES_SHORT, rulesStamp } from "../agent-strict-policy";
import { jobOf, type CadJob } from "../job";
import { docsFingerprint } from "../job-start";
import { setLang } from "../i18n";
import { main, type Io } from "./main";
import { parseArgs, UsageError } from "./args";

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
function io(cwd: string): Io & { out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, stdout: (s: string) => void out.push(s), stderr: (s: string) => void err.push(s), cwd, env: {}, entry: path.join(cwd, "mcad.mjs"), readStdin: async () => "" } as unknown as Io & { out: string[]; err: string[] };
}
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-start-"));
  dirs.push(d);
  return d;
};

describe("mcad start (VS-2)", () => {
  it("rozbor: druh, název, volby; nadbytečný argument = chyba použití", () => {
    expect(parseArgs(["start", "výkres", "Deska A", "--out", "x", "--json"])).toMatchObject({ cmd: "start", words: ["výkres", "Deska A"], out: "x", json: true });
    expect(() => parseArgs(["start", "a", "b", "c"])).toThrow(UsageError);
  });
  it("text: ID, pravidla s otiskem, otisk dokumentace, kapitoly s textem; soubor .mcad nese zakázku", async () => {
    const cwd = tmp();
    const o = io(cwd);
    expect(await main(["start", "model", "Zkušební deska", "--out", "out"], o)).toBe(0);
    const text = o.out.join("\n");
    expect(text).toMatch(/✓ zakázka Z\d{8}-[0-9a-f]{4} začata – druh model, název „Zkušební deska“/);
    expect(text).toContain(rulesStamp());
    expect(text).toContain(AGENT_RULES_SHORT.cs);
    expect(text).toContain(docsFingerprint());
    // kolo 19 (N19-23): text kapitol v out/zakazka-start.txt (stdout jen odkaz), --full vypíše vše
    expect(text).toContain("  2. Kontrola před předáním modelu nebo výkresu");
    expect(fs.readFileSync(path.join(cwd, "out", "zakazka-start.txt"), "utf8")).toContain("## Kontrola před předáním modelu nebo výkresu");
    expect(text).toMatch(/Pokračuj: mcad run skript\.txt --open "out\/Zkušební deska\.mcad"/);
    const doc = JSON.parse(fs.readFileSync(path.join(cwd, "out", "Zkušební deska.mcad"), "utf8")) as { name: string; job: CadJob };
    expect(doc.name).toBe("Zkušební deska");
    expect(jobOf(doc)?.kind).toBe("model");
    expect(doc.job.rules).toBe(rulesStamp().split(" ")[1]);
  });
  it("--json: strojová odpověď; neznámý druh = kód 3", async () => {
    const cwd = tmp();
    const o = io(cwd);
    expect(await main(["start", "sestava", "Celek", "--out", "o2", "--json"], o)).toBe(0);
    const j = JSON.parse(o.out.join("")) as { job: string; kind: string; chapters: { title: string; text: string }[]; file: string; rules: string };
    expect(j.kind).toBe("assembly");
    expect(j.chapters.length).toBeGreaterThanOrEqual(4);
    expect(j.chapters.every((c) => c.text.length > 100)).toBe(true);
    expect(j.rules).toBe(rulesStamp());
    expect(JSON.parse(fs.readFileSync(path.join(cwd, j.file), "utf8")).kind).toBe("assembly");
    const bad = io(cwd);
    expect(await main(["start", "trubka", "X"], bad)).toBe(3);
    expect(bad.err.join("")).toMatch(/neznámé slovo „trubka“/);
  });
});

describe("mcad help začíná pravidlem (VS-7)", () => {
  it("první řádky: krátká pravidla, odkaz, začni: zakázka začít, otisk – cs / en", async () => {
    for (const lang of ["cs", "en"] as const) {
      const o = io(tmp());
      expect(await main(["help", "--lang", lang], o)).toBe(0);
      const first = o.out.join("\n").split("\n").slice(0, 2).join("\n");
      expect(first).toContain(AGENT_RULES_SHORT[lang]);
      expect(first).toContain(rulesStamp());
      expect(first).toMatch(lang === "cs" ? /Začni: zakázka začít/ : /Start: job start/);
    }
    setLang("cs");
  });
});
