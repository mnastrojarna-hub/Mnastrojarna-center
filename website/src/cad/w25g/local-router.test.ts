/**
 * Vlna 25 kolo 7 (stopa qr) – nález cizího agenta kola 6 (T03, T04) a ver6: s `--share-store` na místní `php -S` nešel odkaz
 * ověřit (server neměl stránku /s → ✗ share.link-broken). Dodaný směrovač public/cad/share/router.php stránku příjemce
 * obslouží: podle návodu (mistni-uloziste.md) je `odkaz ověřit` ✓ a `předat pdf step odkaz` HOTOVO s `J … link=verified`.
 * Bez směrovače zůstává ✗ (příjemce by odkaz neotevřel) a hláška radí směrovač. Jen místní php -S, žádná síť ven.
 */
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { routerStore } from "./router-store";

const PHP_OK = spawnSync("php", ["-v"], { stdio: "ignore" }).status === 0;
const BASE = ['zakázka začít model "Deska R"', 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', 'nový díl "Deska R"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu"];

let withR: Awaited<ReturnType<typeof routerStore>> = null;
let noR: Awaited<ReturnType<typeof routerStore>> = null;
beforeAll(async () => {
  if (!PHP_OK) return;
  withR = await routerStore();
  noR = await routerStore({ router: false });
}, 60_000);
afterAll(() => {
  withR?.stop();
  noR?.stop();
});

async function run(share: string, lines: string[]) {
  const E = await engine(true);
  const ha = await import("../host-assets");
  ha.setHostAssets({ ...ha.hostAssets(), share: { page: share.replace(/\/cad\/share\/$/, "/cad"), store: share } });
  const h = E.host({ share });
  const r = await E.runReport(E.newWorkspace(), lines.join("\n"), h);
  return { out: E.formatRun(r, { protocol: "full" }), r };
}

describe.skipIf(!PHP_OK)("místní úložiště se směrovačem router.php (stránka /s)", () => {
  it("router.php: /s a /l = 200, úložiště ?ping beze změny; bez směrovače /s = 404", async () => {
    const o = new URL(withR!.base).origin;
    expect((await fetch(`${o}/s`)).status).toBe(200);
    expect((await fetch(`${o}/l`)).status).toBe(200);
    expect(await (await fetch(`${withR!.base}?ping`)).json()).toMatchObject({ ok: true });
    expect((await fetch(`${o}/neexistuje`)).status).toBe(404);
    expect((await fetch(`${new URL(noR!.base).origin}/s`)).status).toBe(404);
  });

  it("podle návodu: sdílet výkres + odkaz ověřit = ✓ ok=1; předat pdf step odkaz = HOTOVO, J link=verified", async () => {
    const a = await run(withR!.base, [...BASE, "sdílet výkres", "odkaz ověřit", "výkres qr", "předat pdf step odkaz"]);
    const url = (a.r.shares ?? [])[0]?.url;
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/s#\w+$/);
    expect(a.out).toMatch(new RegExp(`^= L8 link "Deska R" url=${url!.replace(/[.?#]/g, "\\$&")} ok=1`, "m"));
    expect([...a.out.matchAll(/^= L\d+ value "[^"]*" state=(\S+)/gm)].pop()?.[1], a.out).toBe("hotovo");
    expect(/^J .*$/m.exec(a.out)?.[0]).toMatch(/verified=1 .*link=verified/);
  }, 600_000);

  it("bez směrovače: odkaz ověřit = ✗ share.link-broken s radou spustit router.php", async () => {
    const b = await run(noR!.base, [...BASE, "sdílet výkres", "odkaz ověřit"]);
    expect(b.out).toMatch(/^✗ L8 share\.link-broken/m);
    expect(b.out).toContain("/cad/share/router.php (obslouží stránku /s)");
  }, 600_000);
});
