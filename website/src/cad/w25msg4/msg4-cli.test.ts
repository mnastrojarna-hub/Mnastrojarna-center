/**
 * Vlna 25 kolo 13 (stopa msg4) – skutečný svazek CLI, nálezy ověření kola 12 a cizího agenta kola 12:
 *  (1) jedno pravidlo přísného režimu – otevřený bod k potvrzení ≠ chyba; MATICE pořadí příkazů (`výkres tolerance` ×
 *      `kóta … doplní zákazník poloha`, `--strict` / `přísně` / bez), K POTVRZENÍ R23 / A21, změna zadání za `přísně`,
 *      a kontrola, že skutečná chyba (tolerance bez „?“, ±5 na funkční kótě) přísný běh dál zastaví;
 *  (2) řádek P po HOTOVO bez „navíc jen otázky“;
 *  (4) `mncad end` v kopii projektu nezmění původní složku (nová značka s `home` i starší bez něj);
 *  (5) `zakázka stav` po předání HOTOVO: J export=ok (z podepsané zprávy), po změně modelu už ne;
 *  (6) N2: dřívější selhání sdílení zpráva nezapomene; Z7: BLOKOVÁNO s ověřeným odkazem → J link=verified.
 * Síť: hlášení na zavřený místní port (MNCAD_REPORT_URL), stránka odkazů 127.0.0.1:9, úložiště jen místní `php -S`
 * (nebo mrtvý místní port). Syntetická deska, žádná zákaznická data.
 */
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const PHP_OK = spawnSync("php", ["-v"], { stdio: "ignore" }).status === 0;
const jLine = (out: string) => [...out.matchAll(/^J .*$/gm)].pop()?.[0] ?? "";
const pLine = (out: string) => [...out.matchAll(/^P .*$/gm)].pop()?.[0] ?? "";
const kv = (j: string, k: string) => new RegExp(`\\b${k}=(\\S+)`).exec(j)?.[1] ?? "";

let tmp = "";
let cli = "";
let dead = "";
let store = "";
let php: ChildProcess | null = null;

async function freePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-msg4-")));
  dead = `http://127.0.0.1:${await freePort()}`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-msg4" }));
  if (PHP_OK) {
    const web = path.join(tmp, "web");
    fs.mkdirSync(path.join(web, "cad", "share"), { recursive: true });
    for (const f of ["index.php", "store.php", "router.php"]) fs.copyFileSync(path.join(PUB, "cad", "share", f), path.join(web, "cad", "share", f));
    const port = await freePort();
    php = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", web, path.join(web, "cad", "share", "router.php")], { stdio: "ignore" });
    store = `http://127.0.0.1:${port}/cad/share/`;
    for (let i = 0; i < 200; i++) {
      try {
        if ((await fetch(`${store}?ping`)).status < 500) break;
      } catch {
        /* ještě neběží */
      }
      await new Promise((r) => setTimeout(r, 50));
    }
  }
}, 240_000);
afterAll(() => {
  php?.kill();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

/** `page` = stránka odkazů: bez ní (místní úložiště) vede odkaz na úložiště samo (směrovač `/s`) */
const env = (page = true): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = {
    ...process.env,
    MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"),
    MNCAD_FONTS: path.join(PUB, "fonts"),
    MNCAD_REPORT_URL: `${dead}/`,
    ...(page ? { MNCAD_ORIGIN: "http://127.0.0.1:9" } : {}),
    MNCAD_LANG: "cs",
    HOME: path.join(tmp, "home"),
  };
  if (!page) delete e.MNCAD_ORIGIN;
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E"]) delete e[k];
  return e;
};
const mncad = (cwd: string, args: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(!args.includes(store) || !store), encoding: "utf8", timeout: 300_000 });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};
let n = 0;
/** nová pracovní složka se zakázkou „Deska“ (výstup `o`) */
const job = (name: string) => {
  const P = path.join(tmp, `${name}-${++n}`);
  fs.mkdirSync(P, { recursive: true });
  expect(mncad(P, ["start", "model", "Deska", "--out", "o"]).status).toBe(0);
  return P;
};
const run = (P: string, lines: string[], extra: string[] = [], first = true) => {
  const f = `s${++n}.txt`;
  fs.writeFileSync(path.join(P, f), lines.join("\n") + "\n");
  return mncad(P, ["run", f, ...(first ? ["--open", "o/Deska.mncad"] : ["--resume", "o/session.mncad-ws"]), "--out", "o", ...extra]);
};
const msg = (P: string) => fs.readFileSync(path.join(P, "o", "predani.txt"), "utf8");

/* ───────────── (1) přísný režim: matice pořadí ───────────── */

const BRIEF_POS = 'zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník. Materiál ocel."';
const BASE = ["kvádr 100 60 10", "díra 6 skrz v 20 30", "díra 6 skrz v 80 30", "výkres z modelu", "výkres dokótovat"];
const TOL = "výkres tolerance a4 H7";
const MARK = "kóta a4 doplní zákazník poloha";

describe("msg4 (1): otevřený bod k potvrzení ≠ chyba – matice pořadí", () => {
  const cases: { id: string; lines: string[]; extra: string[] }[] = [
    { id: "tol→mark --strict", lines: [BRIEF_POS, ...BASE, TOL, MARK, "předat pdf step"], extra: ["--strict"] },
    { id: "mark→tol --strict", lines: [BRIEF_POS, ...BASE, MARK, TOL, "předat pdf step"], extra: ["--strict"] },
    { id: "tol→mark přísně", lines: ["přísně", BRIEF_POS, ...BASE, TOL, MARK, "předat pdf step"], extra: [] },
    { id: "mark→tol přísně", lines: ["přísně", BRIEF_POS, ...BASE, MARK, TOL, "předat pdf step"], extra: [] },
    { id: "tol→mark bez přísného", lines: [BRIEF_POS, ...BASE, TOL, MARK, "předat pdf step"], extra: [] },
  ];
  for (const c of cases)
    it(`${c.id}: bez STOP, K POTVRZENÍ, missing=1, otázka na polohu`, () => {
      const P = job("ord");
      const r = run(P, c.lines, c.extra);
      const j = jLine(r.out);
      expect(r.status, r.out.slice(-3000)).toBe(0);
      expect(r.out).not.toMatch(/stop=L/);
      expect(kv(j, "cmd")).toBe("ok");
      expect(kv(j, "missing")).toBe("1");
      expect(msg(P)).toMatch(/^Stav: K POTVRZENÍ$/m);
      expect(msg(P)).toMatch(/kóta a4 .*poloha\?/);
    });

  it("skutečná chyba dál zastaví: H7 bez „?“ a bez tolerance polohy (--strict) → STOP R9c", () => {
    const P = job("err");
    const r = run(P, [BRIEF_POS, ...BASE, TOL, "předat pdf step"], ["--strict"]);
    expect(r.status).toBe(2);
    expect(r.out).toMatch(/stop=L\d+:drawing\.dim-untoleranced-functional/);
  });

  it("skutečná chyba dál zastaví: ±5 na funkční kótě (--strict) → STOP před předáním", () => {
    const P = job("err2");
    const r = run(P, ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "výkres tolerance a3 ±5", "předat pdf step"], ["--strict"]);
    expect(r.status).toBe(2);
    expect(kv(jLine(r.out), "cmd")).toBe("stop");
  });

  it("R23 kóta „?“ (handover.pending) i A21 rozměr bez zdroje (handover.unsourced) pod --strict: bez STOP, K POTVRZENÍ", () => {
    const P = job("unsrc");
    const r = run(P, ['zadání "Deska 100 × 60 × 10. Materiál ocel."', "kvádr 100 60 10", "díra 6 skrz v 20 30", "výkres z modelu", "výkres dokótovat", "předat pdf step"], ["--strict"]);
    expect(r.status, r.out.slice(-3000)).toBe(0);
    expect(r.out).toMatch(/⚠ L\d+ handover\.(?:unsourced|pending)/);
    expect(kv(jLine(r.out), "cmd")).toBe("ok");
    expect(msg(P)).toMatch(/^Stav: K POTVRZENÍ$/m);
    expect(msg(P)).not.toMatch(/BLOKOVÁNO/);
  });

  it("nové zadání za řádkem `přísně` (⚠ kit.brief-changed) běh nezastaví; předání K POTVRZENÍ se změnou zadání", () => {
    const P = job("brief");
    expect(run(P, ['zadání "Deska 100 × 60 × 10. Materiál ocel."', "kvádr 100 60 10", "výkres z modelu", "výkres dokótovat", "předat pdf step"]).status).toBe(0);
    const r = run(P, ["přísně", 'zadání "Deska 100 × 60 × 12. Materiál ocel."', 'upravit "Kvádr 1" size.2=12', "výkres přepočítat", "předat pdf step"], [], false);
    expect(r.out).toMatch(/⚠ L\d+ kit\.brief-changed/);
    expect(r.out).not.toMatch(/stop=L/);
    expect(r.status, r.out.slice(-3000)).toBe(0);
    expect(msg(P)).toMatch(/^Stav: K POTVRZENÍ$/m);
  });
});

/* ───────────── (2) P po HOTOVO, (5) stav po předání ───────────── */

describe("msg4 (2)+(5): řádek P po HOTOVO a J nástroje stav po předání", () => {
  it("HOTOVO: P = zpráva beze změny a nic jiného; `zakázka stav` pak J export=ok, po změně modelu export=none", () => {
    const P = job("hotovo");
    const r = run(P, ['zadání "Deska 100 × 60 × 10, díra Ø10 skrz v 50; 30. Materiál ocel."', "kvádr 100 60 10", "díra 10 skrz v 50 30", "výkres z modelu", "výkres dokótovat", "předat pdf step"]);
    expect(r.status, r.out.slice(-3000)).toBe(0);
    expect(msg(P)).toMatch(/^Stav: HOTOVO$/m);
    expect(pLine(r.out)).toMatch(/beze změny a nic jiného/);
    expect(pLine(r.out)).not.toMatch(/navíc/);
    const s = run(P, ["zakázka stav"], [], false);
    const j = jLine(s.out);
    expect(kv(j, "export")).toBe("ok");
    expect(kv(j, "verified")).toBe("1");
    expect(pLine(s.out)).toMatch(/^P R24: předáno/);
    // změna modelu po předání: výstupy předání už neplatí – J je nepřevezme
    const c = run(P, ['upravit "Kvádr 1" size.2=12', "zakázka stav"], [], false);
    expect(kv(jLine(c.out), "export")).toBe("none");
  });
});

/* ───────────── (4) mncad end v kopii projektu ───────────── */

describe("msg4 (4): zakázka se váže na složku, ne na kopii id", () => {
  const prep = () => {
    const A = job("orig");
    expect(run(A, ["kvádr 80 50 10"]).status).toBe(0);
    const B = `${A}-kopie`;
    fs.cpSync(A, B, { recursive: true });
    return { A, B };
  };
  const ended = (P: string) => (JSON.parse(fs.readFileSync(path.join(P, "o", "Deska.mncad"), "utf8")) as { job?: { ended?: string } }).job?.ended;

  it("nová značka (home): end v kopii uzavře jen kopii, originál beze změny (dokument, záloha značky, značka)", () => {
    const { A, B } = prep();
    const before = fs.readFileSync(path.join(A, "o", "Deska.mncad"), "utf8");
    const backup = fs.readdirSync(path.join(A, "o")).filter((f) => /zaloha/.test(f));
    const e = mncad(B, ["end"]);
    expect(e.status).toBe(0);
    expect(e.out).toMatch(/o\/Deska\.mncad/);
    expect(e.out).not.toContain(A + path.sep);
    expect(ended(B)).toBeTruthy();
    expect(ended(A)).toBeUndefined();
    expect(fs.readFileSync(path.join(A, "o", "Deska.mncad"), "utf8")).toBe(before);
    expect(fs.readdirSync(path.join(A, "o")).filter((f) => /zaloha/.test(f))).toEqual(backup);
    expect(fs.existsSync(path.join(A, ".mncad-zakazka.json"))).toBe(true);
  });

  it("starší značka bez home: cesta se najde ve složce kopie; originál beze změny", () => {
    const { A, B } = prep();
    const mf = path.join(B, ".mncad-zakazka.json");
    const m = JSON.parse(fs.readFileSync(mf, "utf8")) as Record<string, unknown>;
    delete m.home;
    fs.writeFileSync(mf, JSON.stringify(m, null, 2));
    expect(mncad(B, ["end"]).status).toBe(0);
    expect(ended(B)).toBeTruthy();
    expect(ended(A)).toBeUndefined();
  });
});

/* ───────────── (6) N2 a Z7 ───────────── */

describe("msg4 (6): zpráva nezapomene selhání sdílení; BLOKOVÁNO s odkazem = J", () => {
  it("N2: sdílení na mrtvé úložiště v běhu 1, `předat pdf step` v běhu 2 → „Odkaz: žádný – sdílení v zakázce selhalo …“", () => {
    const P = job("n2");
    const store0 = `${dead}/cad/share/`;
    const a = run(P, ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "sdílet výkres"], ["--share-store", store0]);
    expect(a.out).toMatch(/✗ L6 share\./);
    const b = run(P, ["předat pdf step"], ["--share-store", store0], false);
    expect(b.status, b.out.slice(-3000)).toBe(0);
    expect(msg(P)).toMatch(/^Odkaz: žádný – sdílení v zakázce selhalo \(share\.[a-z-]+, příkaz „sdílet výkres“\) a znovu neproběhlo/m);
  });

  it.skipIf(!PHP_OK)("Z7: ověřený odkaz, pak `předat … blokováno` v dalším běhu → zpráva „ověřen jako příjemce“ a J link=verified", () => {
    const P = job("z7");
    const a = run(P, ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "sdílet výkres", "výkres qr vpravo dole", "odkaz ověřit"], ["--share-store", store]);
    expect(kv(jLine(a.out), "link"), a.out.slice(-3000)).toBe("verified");
    const b = run(P, ['předat pdf step odkaz blokováno "chybí výpočet pevnosti"'], ["--share-store", store], false);
    const m = msg(P);
    expect(m).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(m).toMatch(/^Odkaz: \S+ – ověřen jako příjemce/m);
    expect(kv(jLine(b.out), "link")).toBe("verified");
    expect(kv(jLine(m), "link")).toBe("verified");
    expect(kv(jLine(b.out), "verified")).toBe("0");
  });
});
