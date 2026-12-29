/**
 * Automatická aktualizace webu (public/nasazeni/index.php + scripts/web-release.mjs) proti skutečnému PHP:
 * vydání → stažení → ověření → výměna. Zdroj vydání je místní HTTP server místo GitHubu.
 */
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { jeOstryWeb, postrcAktualizaci } from "../../components/web-update";

const SITE = join(__dirname, "../../..");
const hasPhp = spawnSync("php", ["-v"]).status === 0;
type Manifest = { tag: string; files: { p: string; s: number; h: string; o: number; k: number }[]; packs: { name: string }[] };
type Reply = { ok: boolean; state?: string; error?: string; detail?: string; installed?: string | null; changed?: number; removed?: number; cli?: string };

const put = (dir: string, files: Record<string, string>) => {
  for (const [p, v] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), v);
  }
};

describe.skipIf(!hasPhp)("aktualizace webu z vydání", () => {
  let base: string, web: string, rel: string, src: Server, php: ChildProcess, url: string;
  const site = (n: number, extra: Record<string, string> = {}) => ({
    "index.html": `<h1>v${n}</h1>`,
    ".htaccess": `# v${n}`,
    "cad/index.html": `cad ${n}`,
    "cad/share/index.php": "<?php // share",
    "cad/cli/latest.json": JSON.stringify({ version: `0.1.0-${n}` }),
    [`_next/static/a${n}.js`]: `js${n}`.repeat(1000),
    "img/stejny.svg": "<svg/>",
    "nasazeni/index.php": readFileSync(join(SITE, "public/nasazeni/index.php"), "utf8"),
    "nasazeni/cacert.pem": "test",
    ...extra,
  });
  const release = (n: number, extra?: Record<string, string>) => {
    const out = join(base, `out${n}`);
    put(out, site(n, extra));
    rmSync(rel, { recursive: true, force: true });
    execFileSync("node", [join(SITE, "scripts/web-release.mjs"), out, rel, `web-${n}`, String(n).repeat(40).slice(0, 40)]);
  };
  const step = async (q = "krok") => (await (await fetch(`${url}/nasazeni/?${q}`)).json()) as Reply;
  const run = async () => {
    for (let i = 0; i < 20; i++) {
      const r = await step();
      if (!r.ok || r.state === "hotovo" || r.state === "aktualni") return r;
    }
    throw new Error("nedoběhlo");
  };
  const manifest = () => JSON.parse(readFileSync(join(rel, "manifest.json"), "utf8")) as Manifest;
  const read = (p: string) => readFileSync(join(web, p), "utf8");

  beforeAll(async () => {
    base = mkdtempSync(join(tmpdir(), "nasazeni-"));
    rel = join(base, "rel");
    src = createServer((q, s) => {
      const f = join(rel, (q.url ?? "").replace(/^.*\//, ""));
      if (!existsSync(f)) return void s.writeHead(404).end();
      s.end(readFileSync(f));
    });
    await new Promise<void>((r) => src.listen(0, "127.0.0.1", r));
  });
  beforeEach(async () => {
    php?.kill();
    const host = join(base, `host-${Math.random().toString(36).slice(2)}`);
    web = join(host, "www");
    // web nahraný ručně: stará verze, data sdílených odkazů a cizí soubor
    put(web, { "index.html": "stará", "cad/share/data/x.bin": "sdíleno", "rucne.pdf": "cizí", "nasazeni/index.php": "" });
    copyFileSync(join(SITE, "public/nasazeni/index.php"), join(web, "nasazeni/index.php"));
    // náhodný port může být obsazený – PHP se pak hned ukončí a zkusí se jiný
    for (let attempt = 0; attempt < 5; attempt++) {
      const port = 20000 + Math.floor(Math.random() * 12000);
      url = `http://127.0.0.1:${port}`;
      const p = (php = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", web], { stdio: "ignore", env: { ...process.env, MN_DEPLOY_SOURCE: `http://127.0.0.1:${(src.address() as AddressInfo).port}` } }));
      for (let i = 0; i < 100 && p.exitCode === null; i++) {
        await new Promise((r) => setTimeout(r, 50));
        if (await fetch(`${url}/nasazeni/?stav`).then(() => p.exitCode === null, () => false)) return;
      }
      p.kill();
    }
    throw new Error("PHP nenaběhlo");
  }, 60_000);
  afterAll(() => {
    php?.kill();
    src?.close();
    rmSync(base, { recursive: true, force: true });
  });

  it("první instalace přes ručně nahraný web, opakování nic nemění, cizí soubory zůstanou", async () => {
    release(1);
    expect(await run()).toMatchObject({ ok: true, state: "hotovo", cli: "0.1.0-1" });
    for (const [p, v] of Object.entries(site(1))) expect(read(p), p).toBe(v);
    expect(read("cad/share/data/x.bin")).toBe("sdíleno");
    expect(read("rucne.pdf")).toBe("cizí");
    expect(await run()).toMatchObject({ state: "aktualni" });
    expect(await step("stav")).toMatchObject({ ok: true, state: "klid", installed: "1".repeat(40) });
  });

  it("další vydání mění jen rozdíl; předchozí soubory zůstanou jedno vydání (otevřené stránky), pak se uklidí", async () => {
    release(1);
    await run();
    release(2);
    expect(await run()).toMatchObject({ state: "hotovo", changed: 5 });
    expect(read("index.html")).toBe("<h1>v2</h1>");
    expect(existsSync(join(web, "_next/static/a1.js"))).toBe(true);
    release(3);
    await run();
    expect(existsSync(join(web, "_next/static/a1.js"))).toBe(false);
    expect(existsSync(join(web, "_next/static/a2.js"))).toBe(true);
    expect(read("cad/share/data/x.bin")).toBe("sdíleno");
    expect(read("rucne.pdf")).toBe("cizí");
  });

  it("zbytky staré ručně nahrané verze se uklidí jen ve složkách ze sestavení, čerstvé a cizí soubory zůstanou", async () => {
    const old = ["_next/static/stare.js", "_next/static/hloub/dalsi.css", "cad/cli/0.1.0-0123abcd/mcad.mjs", "vendor/occt-0.0.1/occt.wasm"];
    const cizi = ["moje/stare.js", "google123.html", "cad/cli/poznamka.txt", "vendor/moje-1/x.js", "cad/share/data/a.bin"];
    put(web, Object.fromEntries([...old, ...cizi, "_next/static/cerstve.js"].map((p) => [p, "x"])));
    const kdy = new Date(Date.now() - 10 * 86400_000);
    for (const p of [...old, ...cizi]) utimesSync(join(web, p), kdy, kdy);
    release(8);
    expect(await run()).toMatchObject({ state: "hotovo", removed: old.length });
    for (const p of old) expect(existsSync(join(web, p)), p).toBe(false);
    expect(existsSync(join(web, "vendor/occt-0.0.1"))).toBe(false);
    for (const p of [...cizi, "_next/static/cerstve.js", "_next/static/a8.js"]) expect(existsSync(join(web, p)), p).toBe(true);
  });

  it("poškozený balík se neinstaluje a web zůstane beze změny; po opravě vydání doběhne", async () => {
    release(4);
    const pack = join(rel, manifest().packs[0].name);
    const good = readFileSync(pack);
    const bad = Buffer.from(good);
    bad[3] ^= 1;
    writeFileSync(pack, bad);
    expect(await run()).toMatchObject({ ok: false, error: "pack_hash" });
    expect(read("index.html")).toBe("stará");
    expect(existsSync(join(web, "cad/index.html"))).toBe(false);
    writeFileSync(pack, good);
    expect(await run()).toMatchObject({ state: "hotovo" });
  });

  it.each(["../mimo.php", "/etc/x", "cad/share/data/x.bin", "a/../../b", "CAD/share/data/y", "nasazeni/data/z", "a\\..\\b"])("cesta „%s“ v manifestu = odmítnuto", async (p) => {
    release(5);
    const m = manifest();
    m.files[0].p = p;
    writeFileSync(join(rel, "manifest.json"), JSON.stringify(m));
    expect(await run()).toMatchObject({ ok: false, error: "manifest_invalid" });
    expect(read("index.html")).toBe("stará");
    expect(read("cad/share/data/x.bin")).toBe("sdíleno");
  });

  it("vydání bez hlavní stránky nebo bez aktualizace samé se nesestaví ani nenainstaluje", async () => {
    release(6);
    const m = manifest();
    m.files = m.files.filter((f) => f.p !== "nasazeni/index.php");
    writeFileSync(join(rel, "manifest.json"), JSON.stringify(m));
    expect(await run()).toMatchObject({ ok: false, error: "manifest_invalid" });
    const out = join(base, "prazdny");
    put(out, { "index.html": "x" });
    expect(spawnSync("node", [join(SITE, "scripts/web-release.mjs"), out, join(base, "r2"), "web-9", "9".repeat(40)]).status).toBe(1);
  });

  it("volání z prohlížeče návštěvníka hledá nové vydání nejvýš jednou za 10 minut, rozdělanou práci dokončí", async () => {
    release(10);
    expect((await run()).state).toBe("hotovo");
    release(11);
    expect(await step("krok=auto")).toMatchObject({ ok: true, state: "klid", wait: 600 });
    expect(read("index.html")).toBe("<h1>v10</h1>");
    expect((await run()).state).toBe("hotovo");
    expect(read("index.html")).toBe("<h1>v11</h1>");

    const stavy = ["porovnani", "stahovani", "hotovo", "klid"];
    const volano: string[] = [];
    await postrcAktualizaci(async (u) => (volano.push(u), { state: stavy[volano.length - 1] }), async () => undefined);
    expect(volano).toEqual(Array(3).fill("/nasazeni/?krok=auto"));
    expect(await postrcAktualizaci(() => Promise.reject(new Error("síť")), async () => undefined)).toBe(1);
    expect(["www.mnastrojarna.cz", "localhost", "zly-mnastrojarna.cz"].map(jeOstryWeb)).toEqual([true, false, false]);
  });

  it("pracovní data leží mimo web, zdroj nejde změnit z požadavku", async () => {
    release(7);
    await run();
    expect(readdirSync(dirname(web))).toContain("web-nasazeni-data");
    expect(existsSync(join(web, "nasazeni/data"))).toBe(false);
    const php56 = readFileSync(join(SITE, "public/nasazeni/index.php"), "utf8");
    expect(php56).not.toMatch(/\$_(POST|REQUEST|COOKIE)/);
    expect(php56.match(/\$_GET\[[^\]]+\]/g)).toEqual(["$_GET['krok']", "$_GET['krok']"]);
    // PHP 5.6: bez syntaxe z PHP 7+
    expect(php56).not.toMatch(/\?\?|<=>|\bfn\s*\(|\?->|: (string|int|array|void|bool)\b\s*\{/);
  });
});
