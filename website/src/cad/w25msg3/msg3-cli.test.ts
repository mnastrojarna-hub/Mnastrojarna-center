/**
 * Vlna 25 kolo 11 (stopa msg3) – skutečný svazek CLI, scénáře z ověření kola 10:
 *  - M3: `--share-store` na mrtvý místní port → žádný odkaz ani QR (ani náhradní dlouhý), J link=none, zpráva „Odkaz: nevytvořen“;
 *  - Z4: `--strict` + `předat blokováno "…"` → bez STOP, relace uložena, predani.txt BLOKOVÁNO;
 *  - Z5: tentýž skript podruhé s `--open` → ✗ job.script-repeated, prvky se nezdvojí;
 *  - bod 5: otevřené body běhu = zpráva = J (NEZDŮVODNĚNÁ kóta po `kóta aN doplní zákazník` + dokótovat);
 *  - bod 6: `výkres export pdf` a pak `--resume` `předat` → ve složce jediné PDF výkresu;
 *  - bod 7: `mncad start` v en bez české citace kapitol.
 * Síť: hlášení na zavřený místní port (MNCAD_REPORT_URL), stránka odkazů MNCAD_ORIGIN na 127.0.0.1:9, úložiště mrtvý místní
 * port – nic nejde na skutečný web. Syntetická deska, žádná zákaznická data.
 */
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
const jNum = (j: string, k: string) => Number(new RegExp(`\\b${k}=(\\d+)`).exec(j)?.[1] ?? NaN);

let tmp = "";
let cli = "";
let dead = "";

async function closedPort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-msg3-")));
  dead = `http://127.0.0.1:${await closedPort()}`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-msg3" }));
}, 240_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (lang = "cs"): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = {
    ...process.env,
    MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"),
    MNCAD_FONTS: path.join(PUB, "fonts"),
    MNCAD_REPORT_URL: `${dead}/`,
    MNCAD_ORIGIN: "http://127.0.0.1:9",
    MNCAD_LANG: lang,
    HOME: path.join(tmp, "home"),
  };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E"]) delete e[k];
  return e;
};
const mncad = (cwd: string, args: string[], lang = "cs") => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(lang), encoding: "utf8", timeout: 300_000 });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};
const dir = (name: string) => {
  const P = path.join(tmp, name);
  fs.mkdirSync(P, { recursive: true });
  return P;
};
const script = (P: string, name: string, lines: string[]) => {
  fs.writeFileSync(path.join(P, name), lines.join("\n") + "\n");
  return name;
};

describe("msg3 CLI", () => {
  it("M3: nedostupné úložiště → žádný odkaz ani QR, J link=none, zpráva bez odkazu", () => {
    const P = dir("m3");
    expect(mncad(P, ["start", "model", "Deska", "--out", "o"]).status).toBe(0);
    script(P, "a.txt", ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25"', "kvádr 80 50 10", "díra 8 skrz v 20 25", "výkres z modelu", "výkres dokótovat", "sdílet výkres", "výkres qr", "předat pdf step odkaz"]);
    const r = mncad(P, ["run", "a.txt", "--open", "o/Deska.mncad", "--out", "o", "--share-store", `${dead}/cad/share/`, "--full"]);
    const out = r.out;
    expect(out).not.toMatch(/share\.fallback-link/);
    expect(out).toMatch(/náhradní dlouhý odkaz na http:\/\/127\.0\.0\.1:9 se nevytváří/);
    expect(out).not.toMatch(/#s=/);
    expect(jLine(out)).toMatch(/\blink=none\b/);
    const msg = fs.readFileSync(path.join(P, "o", "predani.txt"), "utf8");
    expect(msg).toMatch(/^Odkaz: (nevytvořen|žádný)/m);
    // jen vysvětlení v otevřeném bodu („náhradní dlouhý odkaz na … se nevytváří“), žádná adresa odkazu
    expect(msg).not.toMatch(/#s=|127\.0\.0\.1:9\/|^Odkaz: http/m);
  }, 600_000);

  it("Z4: --strict + předat blokováno → bez STOP, relace uložena, zpráva BLOKOVÁNO", () => {
    const P = dir("z4");
    expect(mncad(P, ["start", "model", "Deska", "--out", "o"]).status).toBe(0);
    script(P, "s.txt", ['zadání "Deska 80 × 50 × 10"', "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "uložit", 'předat blokováno "MNCAD neumí pevnostní výpočet"']);
    const r = mncad(P, ["run", "s.txt", "--open", "o/Deska.mncad", "--out", "o", "--strict", "--full"]);
    expect(r.out.split("\n")[0]).not.toMatch(/\bSTOP\b/);
    expect(r.out).not.toMatch(/session\.not-saved/);
    expect(jLine(r.out)).not.toMatch(/cmd=stop/);
    expect(fs.existsSync(path.join(P, "o", "session.mncad-ws"))).toBe(true);
    const msg = fs.readFileSync(path.join(P, "o", "predani.txt"), "utf8");
    expect(msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(msg).not.toMatch(/Relace: neuložena/);
  }, 600_000);

  it("Z5: tentýž skript podruhé s --open → ✗ job.script-repeated, prvky se nezdvojí", () => {
    const P = dir("z5");
    expect(mncad(P, ["start", "model", "Deska", "--out", "o"]).status).toBe(0);
    script(P, "d.txt", ["kvádr 80 50 10", "díra 8 skrz v 20 25"]);
    const a = mncad(P, ["run", "d.txt", "--open", "o/Deska.mncad", "--out", "o"]);
    const featA = /^D .* feat=(\d+)/m.exec(a.out)?.[1];
    expect(featA, a.out).toBe("2");
    const b = mncad(P, ["run", "d.txt", "--open", "o/Deska.mncad", "--out", "o"]);
    expect(b.out).toMatch(/✗ .*job\.script-repeated/);
    expect(b.out).toMatch(/--resume/);
    expect(/^D .* feat=(\d+)/m.exec(b.out)?.[1] ?? "2").toBe("2");
    // pokračování jen novými řádky jde dál
    script(P, "e.txt", ["díra 5 skrz v 60 25"]);
    const c = mncad(P, ["run", "e.txt", "--open", "o/Deska.mncad", "--out", "o"]);
    expect(c.out).not.toMatch(/job\.script-repeated/);
    expect(/^D .* feat=(\d+)/m.exec(c.out)?.[1]).toBe("3");
  }, 600_000);

  it("bod 5 + Z8: otevřené body běhu = zpráva = J; otázka bez zástupné hodnoty", () => {
    const P = dir("cz02");
    expect(mncad(P, ["start", "model", "Deska", "--out", "o"]).status).toBe(0);
    script(P, "s1.txt", [
      'zadání "Deska 100 × 60 × 10; 4× Ø8 skrz, rozteč 80 × 40, souměrně ke středu desky; uprostřed horní plochy kapsa 30 × 20, hloubka kapsy na výkrese chybí; výkres A4"',
      "kvádr 100 60 10",
      "díra 8 skrz v 10 10",
      "pole 2 rozteč 80 směr X 2 rozteč 40 směr Y",
      "skica XY odsazení 10: obdélník 30 20 v 50 30",
      "vysunout 5 odebrat obráceně",
      "výkres A4 na šířku pohledy přední,horní,iso",
      "kótovat",
      "výkres dokótovat",
      "výkres nepředepsané ISO 2768-mK",
    ]);
    mncad(P, ["run", "s1.txt", "--open", "o/Deska.mncad", "--out", "o"]);
    const st = mncad(P, ["run", script(P, "st.txt", ["výkres stav"]), "--resume", "o/session.mncad-ws", "--out", "o"]);
    // kóta hloubky kapsy: řádek „↧5“ ve výpisu kót listu
    const ann = /\b(a\d+) ↧5\b/.exec(st.out)?.[1] ?? "a8";
    script(P, "s2.txt", [`kóta ${ann} doplní zákazník`, "výkres dokótovat", "předat pdf step"]);
    const r = mncad(P, ["run", "s2.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--full"]);
    const runN = Number(/state=[\w-]+ .*\bopen=(\d+)/.exec(r.out)?.[1] ?? NaN);
    const listed = Number(/Otevřené body \((\d+)\):/.exec(r.out)?.[1] ?? 0);
    const msg = fs.readFileSync(path.join(P, "o", "predani.txt"), "utf8");
    const msgN = Number(/^Otevřené body \((\d+)\):/m.exec(msg)?.[1] ?? 0);
    expect(jNum(jLine(r.out), "open"), r.out).toBe(msgN);
    expect(listed, r.out).toBe(msgN);
    expect(runN, r.out).toBe(msgN);
    // integrace kola 11 (drw, Z1): po opravě tabulky R23 a značky „?“ je tento běh K POTVRZENÍ, ne BLOKOVÁNO
    expect(r.out).toMatch(/state=k-potvrzeni .*unjustified=0/);
    expect(msg).not.toMatch(/↧5\?“ – jaká je správná hodnota/);
    expect(msg).toMatch(/„↧\?“ – jaká je správná hodnota\?/);
  }, 900_000);

  it("bod 6: výkres export pdf, pak --resume předat → jediné PDF výkresu", () => {
    const P = dir("one");
    expect(mncad(P, ["start", "model", "Lista", "--out", "o"]).status).toBe(0);
    script(P, "a.txt", ['zadání "Lišta 140 × 30 × 12"', "kvádr 140 30 12", "výkres z modelu", "výkres dokótovat", "výkres export pdf"]);
    mncad(P, ["run", "a.txt", "--open", "o/Lista.mncad", "--out", "o"]);
    mncad(P, ["run", script(P, "b.txt", ["předat"]), "--resume", "o/session.mncad-ws", "--out", "o"]);
    const pdfs = fs.readdirSync(path.join(P, "o")).filter((f) => /^Lista.*\.pdf$/i.test(f));
    expect(pdfs).toEqual(["Lista_vykres.pdf"]);
  }, 600_000);

  it("bod 7: mncad start v en – úvod bez české citace kapitol", () => {
    const P = dir("en");
    const r = mncad(P, ["start", "model", "Plate", "--out", "o"], "en");
    expect(r.status).toBe(0);
    expect(r.out).not.toMatch(/Výsledek: řádek předání|přečti je celé/);
    expect(r.out).toMatch(/rezim-pro-agenty\.en\.md/);
    expect(r.out).toMatch(/Recommended path/);
  }, 300_000);
});
