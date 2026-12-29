/**
 * Místní úložiště krátkých odkazů pro testy stopy state (vlna 25 kolo 4): `php -S 127.0.0.1:<volný port>` nad KOPIÍ
 * public/cad/share (index.php, store.php) v dočasné složce – nikdy produkce ani skutečná Supabase.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { noteBug } from "../w28hlaseni/quiet";

export const PHP_OK = spawnSync("php", ["-v"], { stdio: "ignore" }).status === 0;
const SHARE = path.resolve(__dirname, "../../../public/cad/share");

export type LocalStore = { base: string; stop: () => void };

export async function localStore(o: { /** vlna 25 kolo 6: false = web bez stránky /s (odkaz se u příjemce neotevře) */ pages?: false } = {}): Promise<LocalStore | null> {
  if (!PHP_OK) return null;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mn-w25state-"));
  const www = path.join(root, "www", "cad", "share");
  fs.mkdirSync(www, { recursive: true });
  for (const f of ["index.php", "store.php"]) fs.copyFileSync(path.join(SHARE, f), path.join(www, f));
  if (o.pages !== false) (await import("../w25replay/link-page-fixture")).writeLinkPages(path.join(root, "www")); // vlna 25 kolo 6: stránka /s jako na webu
  const port = await new Promise<number>((res, rej) => {
    const sv = net.createServer();
    sv.once("error", rej);
    sv.listen(0, "127.0.0.1", () => {
      const pt = (sv.address() as net.AddressInfo).port;
      sv.close(() => res(pt));
    });
  });
  const php: ChildProcess = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", path.join(root, "www")], { stdio: "ignore" });
  const stop = () => {
    php.kill();
    fs.rmSync(root, { recursive: true, force: true });
  };
  const base = `http://127.0.0.1:${port}/cad/share/`;
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`${base}?ping`)).ok) return { base, stop };
    } catch (bug0) {
      noteBug(bug0, "local-store.localStore");
      /* ještě neběží */
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  stop();
  return null;
}
