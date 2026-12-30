// Vlna 28 (VE28-11): velké soubory jádra (.wasm) dostanou vedle sebe zabalenou kopii .wasm.br – hosting je sám nebalí a jádro CADu
// šlo na mobil celých 23 MB místo 4,8 MB. Kopii místo originálu posílá pravidlo v out/.htaccess (gen-htaccess.mjs).
import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";
import { CORE, partsStamp, readList, split } from "./rozdel-wasm.mjs";

const brotli = promisify(zlib.brotliCompress);
const MIN = 500_000;
const CACHE = "node_modules/.cache/mcad-br";

/** zabalí obsah největší silou (celé jádro asi minuta, proto mezipaměť podle obsahu) a ověří, že se rozbalí stejně */
async function pack(raw, what) {
  mkdirSync(CACHE, { recursive: true });
  const kept = path.join(CACHE, crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24) + ".br");
  const { BROTLI_PARAM_QUALITY: Q, BROTLI_PARAM_LGWIN: W, BROTLI_PARAM_SIZE_HINT: S } = zlib.constants;
  if (!existsSync(kept)) writeFileSync(kept, await brotli(raw, { params: { [Q]: 11, [W]: 24, [S]: raw.length } }));
  const br = readFileSync(kept);
  if (!zlib.brotliDecompressSync(br).equals(raw)) throw new Error(`${what}: zabalená kopie nesouhlasí`);
  return br;
}
const mb = (n) => (n / 1e6).toFixed(1);

/** jádro po dvou částech (rozdel-wasm.mjs) do out/vendor/jadro/<otisk>-1|2.wasm.br; adresy skládá src/cad/w28start/core-parts.ts */
export async function packParts(dir = "out/vendor/jadro") {
  const stamp = partsStamp();
  if (!stamp) return ["POZOR: jádro se nerozdělilo (seznam funkcí startu je od jiného jádra) – web ho bude stahovat celé"];
  const { one, two } = split(readFileSync(CORE), readList());
  mkdirSync(dir, { recursive: true });
  return Promise.all(
    [one, two].map(async (raw, i) => {
      const br = await pack(raw, `část ${i + 1}`);
      writeFileSync(path.join(dir, `${stamp}-${i + 1}.wasm.br`), br);
      return `jádro část ${i + 1}: ${mb(raw.length)} → ${mb(br.length)} MB`;
    }),
  );
}

export async function packWasm(dirs = ["out/_next/static/media", "out/vendor"]) {
  const files = dirs
    .filter((d) => existsSync(d))
    .flatMap((d) => readdirSync(d, { recursive: true }).map((f) => path.join(d, String(f))))
    .filter((f) => f.endsWith(".wasm"));
  const done = [];
  await Promise.all(
    files.map(async (f) => {
      const raw = readFileSync(f);
      if (raw.length < MIN) return;
      const br = await pack(raw, f);
      writeFileSync(`${f}.br`, br);
      done.push(`${path.basename(f)} ${mb(raw.length)} → ${mb(br.length)} MB`);
    }),
  );
  return done;
}
