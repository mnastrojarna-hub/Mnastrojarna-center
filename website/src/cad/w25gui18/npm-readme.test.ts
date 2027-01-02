/**
 * Vlna 25 kolo 18 (gui, NPM-01/02/04/05): balík npm `mcad` – první spustitelný příklad README.md se tu SPUSTÍ doslova
 * (script.txt + 3 příkazy přes sestavený svazek, očekávané soubory, řádek J), metadata package.json (popis cs/en,
 * klíčová slova), licence programu oddělená od licencí knihoven, CHANGELOG, nápověda jako samostatné příkazy,
 * report --status/--flush a minimální konfigurace MCP. Odkazy „npx -y mncad první“ v llms.txt / schema-pro-ai.md /
 * dokumentaci /cad. Síť: hlášení na zavřený místní port, odkazy 127.0.0.1:9. Neutrální syntetická deska.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");

type NpmDocs = {
  NPM_URL: string;
  FIRST_EXAMPLE: { script: string[]; commands: string[]; files: string[]; jLine: string };
  PKG_DESCRIPTION: string;
  PKG_KEYWORDS: string[];
  licenseTxt(): string;
  changelogMd(): string;
  readmeMd(v: string): string;
  readmeTxt(v: string): string;
};
let docs: NpmDocs;
let tmp = "";
let cli = "";
let dead = "";

async function freePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

beforeAll(async () => {
  docs = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-npm", "npm-docs.mjs")).href)) as NpmDocs;
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mcad-gui18-npm-")));
  dead = `http://127.0.0.1:${await freePort()}`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mcad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mcad", version: "9.9.9-gui18" }));
}, 240_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = {
    ...process.env,
    MCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"),
    MCAD_FONTS: path.join(PUB, "fonts"),
    MCAD_REPORT_URL: `${dead}/`,
    MCAD_ORIGIN: "http://127.0.0.1:9",
    MCAD_LANG: "cs",
    HOME: path.join(tmp, "home"),
    // síťová pojistka i v podprocesu (relativní `--import ./scripts/netguard.mjs` by v jiné cwd nenašel soubor)
    NODE_OPTIONS: `--import ${pathToFileURL(path.join(WEB, "scripts", "netguard.mjs")).href}`,
  };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MCAD_REPORT", "CI", "NODE_ENV", "MCAD_E2E"]) delete e[k];
  return e;
};
/** `npx -y mncad …` z README → týž svazek přes node (npx by stahoval z registru) */
const runCmd = (cwd: string, cmd: string) => {
  const m = /^npx -y mncad (.*)$/.exec(cmd);
  expect(m, cmd).not.toBeNull();
  const args = [...m![1].matchAll(/"([^"]*)"|(\S+)/g)].map((x) => x[1] ?? x[2]);
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 300_000 });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};

describe("README.md – první spustitelný příklad (NPM-01)", () => {
  it("script.txt + 3 příkazy → očekávané soubory a řádek J verified=1 open=0", () => {
    const P = path.join(tmp, "first");
    fs.mkdirSync(P, { recursive: true });
    const ex = docs.FIRST_EXAMPLE;
    // README ukazuje přesně tento skript a tyto příkazy
    const md = docs.readmeMd("0.1.0-test");
    expect(md).toContain(["```text", ...ex.script, "```"].join("\n"));
    expect(md).toContain(["```sh", ...ex.commands, "```"].join("\n"));
    fs.writeFileSync(path.join(P, "script.txt"), ex.script.join("\n") + "\n");
    expect(ex.commands).toHaveLength(3);
    const res = ex.commands.map((c) => runCmd(P, c));
    for (const [i, r] of res.entries()) expect(r.status, `${ex.commands[i]}\n${r.err}\n${r.out.slice(-1500)}`).toBe(0);
    expect(res[0].out).toMatch(/^mcad \d+\.\d+\.\d+-\S+/);
    for (const f of ex.files) expect(fs.existsSync(path.join(P, f)), f).toBe(true);
    const j = [...res[2].out.matchAll(/^J .*$/gm)].pop()?.[0] ?? "";
    // řádek J z README: vše kromě proměnných částí (zakázka, revize) doslova
    const re = new RegExp("^" + ex.jLine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("Z<date>-<id>", "Z\\d{8}-\\w{4}").replace("r·<rev>", "r·\\w+") + "$");
    expect(j).toMatch(re);
    expect(fs.readFileSync(path.join(P, "mcad-out", "predani.txt"), "utf8")).toMatch(/^Stav: HOTOVO$/m);
  }, 600_000);
});

describe("balík npm – metadata, licence, nápověda, hlášení, MCP (NPM-02/04/05)", () => {
  it("popis cs/en a klíčová slova", () => {
    expect(docs.PKG_DESCRIPTION).toMatch(/parametric 3D\/2D CAD/);
    expect(docs.PKG_DESCRIPTION).toMatch(/Parametrický CAD textem/);
    for (const k of ["mnastrojarna", "mn-cad", "parametric-cad", "engineering-drawing", "assembly", "bom", "dxf", "step", "cli"]) expect(docs.PKG_KEYWORDS).toContain(k);
  });
  it("licence programu a knihoven jednoznačně odděleně", () => {
    const lic = docs.licenseTxt();
    expect(lic).toMatch(/Mnástrojárna s\.r\.o\./);
    expect(lic).toMatch(/free of charge for personal and commercial/);
    expect(lic).toMatch(/THIRD_PARTY_LICENSES\.txt/);
    expect(lic).toMatch(/NOT covered by\s+this license/);
    const md = docs.readmeMd("0.1.0-test");
    expect(md).toMatch(/\*\*Program\*\* \(`mcad\.mjs`, `agent-kit\/`\): `LICENSE\.txt`/);
    expect(md).toMatch(/\*\*Third-party components\*\*: `THIRD_PARTY_LICENSES\.txt`/);
    const src = fs.readFileSync(path.join(WEB, "scripts", "cad-cli-build.mjs"), "utf8");
    expect(src).toContain('license: "SEE LICENSE IN LICENSE.txt"');
    expect(src).toMatch(/files: \[[^\]]*"LICENSE\.txt"[^\]]*"CHANGELOG\.md"/);
  });
  it("CHANGELOG, nápověda jako samostatné příkazy, report --status/--flush, minimální MCP", () => {
    expect(docs.changelogMd()).toMatch(/^# Changelog – mcad/);
    expect(docs.changelogMd()).toMatch(/0\.1\.0-<hash>/);
    const md = docs.readmeMd("0.1.0-test");
    for (const c of ["help", "help guide", "help commands", "help cheat", "help search hole thread"]) expect(md).toContain(`\nnpx -y mncad ${c}\n`);
    expect(md).not.toMatch(/help guide \| commands/);
    expect(md).toContain("npx -y mncad report --status --out mcad-out");
    expect(md).toContain("npx -y mncad report --flush --out mcad-out");
    expect(md).toMatch(/fingerprints` \(unique defects/);
    expect(md).toContain('{ "mcpServers": { "mcad": { "command": "npx", "args": ["-y", "mncad", "mcp"] } } }');
    expect(md).toContain(docs.NPM_URL);
    const txt = docs.readmeTxt("0.1.0-test");
    const first = txt.split("\n").findIndex((l) => /npx -y /.test(l));
    expect(txt.split("\n")[first]).toMatch(/^ {2}npx -y mncad run /); // první cesta = npx -y mncad, ne odkaz na .tgz
    expect(txt).toContain(docs.NPM_URL);
  });
  it("mcad help: nápověda jako samostatné příkazy (usage)", async () => {
    const { usageText } = await import("../cli/args");
    expect(usageText()).toContain("mcad help · mcad help guide · mcad help commands · mcad help cheat · mcad help network · mcad help search <slova>");
    expect(usageText()).not.toContain("help [guide|");
  });
  it("balík z webu MCADu jako první cesta (na npm je jen starší verze) v llms.txt, schema-pro-ai.md a dokumentaci /cad", () => {
    const llms = fs.readFileSync(path.join(PUB, "llms.txt"), "utf8");
    const sec = llms.slice(llms.indexOf("## Mnástrojárna CAD"));
    expect(sec.split("\n")[1]).toMatch(/^- \[MCAD v příkazové řádce – první cesta: `npx -y --registry=https:\/\/www\.mnastrojarna\.cz\/cad\/cli\/ mncad`\]/);
    const schema = fs.readFileSync(path.join(PUB, "cad", "schema-pro-ai.md"), "utf8");
    expect(schema.split("\n").slice(0, 4).join("\n")).toMatch(/První cesta: `npx -y --registry=https:\/\/www\.mnastrojarna\.cz\/cad\/cli\/ mncad`/);
    const docsTs = fs.readFileSync(path.join(WEB, "src", "content", "cad-docs.ts"), "utf8");
    const cli = docsTs.indexOf("Běh bez prohlížeče: příkazová řádka mcad");
    expect(docsTs.slice(cli, cli + 400)).toMatch(/Nejrychlejší cesta: `npx -y --registry=https:\/\/www\.mnastrojarna\.cz\/cad\/cli\/ mncad`/);
  });
});
