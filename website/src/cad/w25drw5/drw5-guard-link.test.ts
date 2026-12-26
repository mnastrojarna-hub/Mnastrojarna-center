/**
 * Vlna 25 kolo 14 (drw5):
 *  - bod 9: hák mncad-guard četl ze značky zakázky absolutní `out` → v KOPII projektu hlídal výstupní složku originálu
 *    (`--out mncad-out` v kopii = deny out-outside-job, `--out <originál>/mncad-out` z kopie = povoleno). Teď se `out`
 *    přepočte ke složce, kde značka leží (`home` značky, u starší značky odhad podle existující složky).
 *  - bod 5: `odkaz ověřit` při nedostupném úložišti = ⚠ share.link-unverified a J link=unverified (ne broken);
 *    poškozený obsah dál ✗ share.link-broken / link=broken.
 *  - bod 6: první J po `zakázka začít` bez tělesa (solid=none, origin=undetermined) nesmí říkat verified=1.
 * Úložiště jen místní php -S, hlášení vypnutá, žádná síť ven.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { verdictsOf } from "../engine/agent-state";
import type { Entry, ShareInfo } from "../engine/protocol-types";
import { linkFailCode } from "./link-unverified";
import { verifyFileLink } from "../share-file-verify";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";

process.env.MNCAD_REPORT_URL = "http://127.0.0.1:9/";
process.env.MNCAD_REPORT = "0";

const HOOK = path.resolve(__dirname, "../../../public/cad/agent-kit/claude/hooks/mncad-guard.mjs");
type Hook = {
  findMarker(dirs: string[]): { root: string; out: string } | null;
  decide(input: unknown, marker: unknown, env?: NodeJS.ProcessEnv, home?: string): { rule?: string; why?: string } | null;
};
const hook = async () => (await import(/* @vite-ignore */ pathToFileURL(HOOK).href)) as Hook;

const tmps: string[] = [];
const tmp = () => {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-drw5-")));
  tmps.push(d);
  return d;
};
let stores: LocalStore[] = [];
afterAll(() => {
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true });
  for (const s of stores) s.stop();
  stores = [];
});

const MARK = ".mncad-zakazka.json";
const env = { ...process.env, CLAUDE_PROJECT_DIR: "" } as NodeJS.ProcessEnv;
const bash = (command: string, cwd: string) => ({ tool_name: "Bash", tool_input: { command }, cwd });

describe("bod 9: hák v kopii projektu hlídá výstupní složku kopie, ne originálu", () => {
  for (const withHome of [true, false]) {
    it(withHome ? "značka s home (nová)" : "starší značka bez home – odhad podle existující složky", async () => {
      const h = await hook();
      const base = tmp();
      const A = path.join(base, "orig");
      const B = path.join(base, "kopie");
      for (const d of [A, B]) fs.mkdirSync(path.join(d, "mncad-out"), { recursive: true });
      const marker = { v: 1, job: "Z20261214-abcd", kind: "model", out: path.join(A, "mncad-out"), file: path.join(A, "mncad-out", "Deska.mncad"), ...(withHome ? { home: A } : {}) };
      const text = JSON.stringify(marker);
      fs.writeFileSync(path.join(A, MARK), text);
      fs.writeFileSync(path.join(B, MARK), text); // kopie projektu i se značkou
      const before = fs.readFileSync(path.join(A, MARK), "utf8");

      const mA = h.findMarker([A])!;
      const mB = h.findMarker([B])!;
      expect(mA.out).toBe(path.join(A, "mncad-out"));
      expect(mB.root).toBe(B);
      expect(mB.out).toBe(path.join(B, "mncad-out"));
      // v kopii: vlastní mncad-out povoleno, výstup do originálu = mimo zakázku kopie
      expect(h.decide(bash("npx -y mncad run a.txt --out mncad-out", B), mB, env)).toBeNull();
      const d = h.decide(bash(`npx -y mncad run a.txt --out ${path.join(A, "mncad-out")}`, B), mB, env);
      expect(d?.rule).toBe("out-outside-job");
      expect(d?.why).toContain(path.join(B, "mncad-out"));
      // originál se chová jako dřív a jeho značky se nikdo nedotkl
      expect(h.decide(bash("npx -y mncad run a.txt --out mncad-out", A), mA, env)).toBeNull();
      expect(fs.readFileSync(path.join(A, MARK), "utf8")).toBe(before);
    });
  }
  it("značka s relativním out a bez kopie: beze změny", async () => {
    const h = await hook();
    const A = tmp();
    fs.writeFileSync(path.join(A, MARK), JSON.stringify({ v: 1, job: "Z1", out: "vystup", home: A }));
    expect(h.findMarker([A])!.out).toBe(path.join(A, "vystup"));
  });
});

/* ───────────── bod 5: verdikty bez jádra ───────────── */

const share = (url: string): ShareInfo => ({ url, mode: "store", bytes: 1, exp: null }) as ShareInfo;
const e = (level: Entry["level"], code: string, text: string): Entry => ({ level, code, text, line: 1 }) as Entry;
const rep = (urls: string[], entries: Entry[]) => ({ ok: true, counts: { ok: 0, note: 0, warn: 0, error: 0 }, docs: [], files: [], entries, shares: urls.map(share), share: urls.length ? share(urls[urls.length - 1]) : undefined }) as unknown as Parameters<typeof verdictsOf>[0];
const U = "http://127.0.0.1:1/cad/s#AAA";

describe("bod 5: neověřitelný odkaz ≠ poškozený", () => {
  it("linkFailCode: network → share.link-unverified, ostatní důvody → share.link-broken", () => {
    expect(linkFailCode("network")).toBe("share.link-unverified");
    for (const r of ["notfound", "decrypt", "mismatch", "expired", "password"]) expect(linkFailCode(r)).toBe("share.link-broken");
  });
  it("verifyFileLink: odmítnuté spojení = network (neověřeno), neplatná adresa = unrecognized (vadný odkaz)", async () => {
    const id = "AbCdEfGh12";
    const key = "A".repeat(22);
    const dead = await verifyFileLink(`http://127.0.0.1:9/cad/soubor/index.html#f=${id}.${key}&open`, { fetchFn: (async () => { throw new TypeError("fetch failed"); }) as typeof fetch });
    expect(dead).toMatchObject({ ok: false, reason: "network" });
    expect(linkFailCode(dead.ok ? "" : dead.reason)).toBe("share.link-unverified");
    const bad = await verifyFileLink(`http://127.A.0.1:34763/cad/soubor/index.html#f=${id}.${key}&open`);
    expect(bad).toMatchObject({ ok: false, reason: "unrecognized" });
    expect(linkFailCode(bad.ok ? "" : bad.reason)).toBe("share.link-broken");
  });
  it("J link: ⚠ unverified → unverified; ✗ broken → broken; pozdější ✓ ověření přebije obojí", () => {
    expect(verdictsOf(rep([U], [e("warn", "share.link-unverified", "x")]), null).link).toBe("unverified");
    expect(verdictsOf(rep([U], [e("measure", "link", `url=${U} ok=1`), e("warn", "share.link-unverified", "x")]), null).link).toBe("unverified");
    expect(verdictsOf(rep([U], [e("warn", "share.link-unverified", "x"), e("measure", "link", `url=${U} ok=1`)]), null).link).toBe("verified");
    expect(verdictsOf(rep([U], [e("warn", "share.link-unverified", "x"), e("error", "share.link-broken", "y")]), null).link).toBe("broken");
    expect(verdictsOf(rep([U], [e("error", "share.link-broken", "y"), e("warn", "share.link-unverified", "x")]), null).link).toBe("unverified");
  });
});

describe.skipIf(!PHP_OK)("bod 5 + 6 v jádře (místní php úložiště)", () => {
  const jOf = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
  it("bod 6: J po zakázka začít bez tělesa = verified=0", async () => {
    const E = await engine(true);
    const ws = E.newWorkspace();
    const out = E.formatRun(await E.runReport(ws, 'zakázka začít model "Deska"', E.host()), { protocol: "full" });
    const j = jOf(out);
    expect(j).toMatch(/solid=none/);
    expect(j).toMatch(/origin=undetermined/);
    expect(j).toMatch(/ verified=0 /);
  }, 300_000);

  it("bod 6 v prohlížeči: jiná záložka s tělesem + nový prázdný díl a zakázka začít = verified=0", async () => {
    const E = await engine(true);
    const ws = E.newWorkspace();
    await E.runReport(ws, 'nový díl "Jiný"\nkvádr 20 20 5', E.host());
    const out = E.formatRun(await E.runReport(ws, 'nový díl "Prázdný"\nzakázka začít model "Prázdný"', E.host()), { protocol: "full" });
    const j = jOf(out);
    expect(j).toMatch(/origin=undetermined/);
    expect(j, out).toMatch(/ verified=0 /);
  }, 300_000);

  it("úložiště zastavené po sdílení: odkaz ověřit = ⚠ share.link-unverified, J link=unverified; běžící úložiště = ověřen", async () => {
    const st = (await localStore())!;
    stores.push(st);
    const E = await engine(true);
    const ws = E.newWorkspace();
    const base = 'zakázka začít model "Deska"\nzadání "Deska 80 × 50 × 10"\nnový díl "Deska"\nkvádr 80 50 10\nvýkres z modelu\nvýkres dokótovat\nsdílet výkres';
    const h = E.host({ share: st.base });
    const out1 = E.formatRun(await E.runReport(ws, base + "\nodkaz ověřit", h), { protocol: "full" });
    expect(out1).not.toMatch(/share\.link-(broken|unverified)/);
    expect(jOf(out1)).toMatch(/link=verified/);
    st.stop();
    const out2 = E.formatRun(await E.runReport(ws, "odkaz ověřit", h), { protocol: "full" });
    expect(out2, out2).toMatch(/⚠ L1 share\.link-unverified/);
    expect(out2).not.toMatch(/share\.link-broken/);
    expect(jOf(out2)).toMatch(/link=unverified/);
  }, 600_000);
});
