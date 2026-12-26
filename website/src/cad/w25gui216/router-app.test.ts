/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-06): místní úložiště `php -S … router.php` nad statickým exportem. Dřív `/s#KÓD`
 * (a rada v dialogu „otevřít …/s a kód tam zadat“) vedly vždy na zástupnou stránku bez CADu, i když ve složce aplikace
 * byla. Nyní: je-li ve složce `cad/index.html`, směrovač `/s` a `/l` obslouží jako `.htaccess` na hostingu (302 na
 * `/cad/?kod=1`, `/cad/?zive=1`); bez aplikace zůstává zástupná stránka (200, `odkaz ověřit` dál ✓). Jen místní php -S.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PHP_OK = spawnSync("php", ["-v"], { stdio: "ignore" }).status === 0;
const SHARE = path.resolve(__dirname, "../../../public/cad/share");

type Srv = { origin: string; stop: () => void };
async function serve(app: boolean): Promise<Srv> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mn-w25gui216-"));
  fs.mkdirSync(path.join(root, "cad", "share"), { recursive: true });
  for (const f of ["index.php", "store.php", "router.php"]) fs.copyFileSync(path.join(SHARE, f), path.join(root, "cad", "share", f));
  if (app) {
    for (const d of ["cad", "en/cad", "de/cad"]) {
      fs.mkdirSync(path.join(root, d), { recursive: true });
      fs.writeFileSync(path.join(root, d, "index.html"), `<!doctype html><title>APP ${d}</title><p>APP ${d}</p>`);
    }
  }
  const port = await new Promise<number>((res, rej) => {
    const sv = net.createServer();
    sv.once("error", rej);
    sv.listen(0, "127.0.0.1", () => {
      const pt = (sv.address() as net.AddressInfo).port;
      sv.close(() => res(pt));
    });
  });
  const php: ChildProcess = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", root, path.join(root, "cad", "share", "router.php")], { stdio: "ignore" });
  const stop = () => {
    php.kill();
    fs.rmSync(root, { recursive: true, force: true });
  };
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`${origin}/cad/share/?ping`)).ok) return { origin, stop };
    } catch {
      /* ještě neběží */
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  stop();
  throw new Error("php -S nenaběhl");
}

let withApp: Srv | null = null;
let noApp: Srv | null = null;
beforeAll(async () => {
  if (!PHP_OK) return;
  withApp = await serve(true);
  noApp = await serve(false);
}, 60_000);
afterAll(() => {
  withApp?.stop();
  noApp?.stop();
});

describe.skipIf(!PHP_OK)("router.php: /s a /l s aplikací ve složce = přesměrování na CAD (GUI16-06)", () => {
  it.each([
    ["/s", "/cad/?kod=1"],
    ["/s/", "/cad/?kod=1"],
    ["/l", "/cad/?zive=1"],
    ["/en/s", "/en/cad/?kod=1"],
    ["/de/l", "/de/cad/?zive=1"],
  ])("%s → 302 %s", async (from, to) => {
    const r = await fetch(`${withApp!.origin}${from}`, { redirect: "manual" });
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(to);
  });

  it("příjemce /s#KÓD skončí na stránce CADu (ne na zástupné stránce); odkaz ověřit = 200", async () => {
    const r = await fetch(`${withApp!.origin}/s`);
    expect(r.status).toBe(200);
    const t = await r.text();
    expect(t).toContain("APP cad");
    expect(t).not.toContain("Místní zkušební úložiště");
  });

  it("bez aplikace ve složce: /s a /l dál zástupná stránka 200 (odkaz ověřit ✓), úložiště beze změny", async () => {
    for (const p of ["/s", "/l"]) {
      const r = await fetch(`${noApp!.origin}${p}`, { redirect: "manual" });
      expect(r.status).toBe(200);
      expect(await r.text()).toContain("Místní zkušební úložiště");
    }
    expect(await (await fetch(`${noApp!.origin}/cad/share/?ping`)).json()).toMatchObject({ ok: true });
  });
});
