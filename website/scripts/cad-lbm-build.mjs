/**
 * Vlna 28, SI28-04 – překlad jádra tunelu (src/cad/w28tunel/lbm.c) do WebAssembly. Potřebuje clang a wasm-ld (LLVM 16+), nic se
 * nestahuje. Výstup lbm.wasm.ts je v repozitáři, takže k sestavení webu překladač potřeba není; otisk zdroje hlídá zkouška.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = path.resolve(import.meta.dirname, "../src/cad/w28tunel");
const src = path.join(dir, "lbm.c");
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lbm-")), "lbm.wasm");
execFileSync("clang", ["--target=wasm32", "-O3", "-ffast-math", "-msimd128", "-mbulk-memory", "-nostdlib", "-Wall", "-Wno-unused-function", "-Wl,--no-entry", "-Wl,--import-memory", "-Wl,--strip-all", "-Wl,-z,stack-size=262144", "-o", out, src], { stdio: "inherit" });
const wasm = fs.readFileSync(out);
fs.rmSync(path.dirname(out), { recursive: true });
const sha = createHash("sha256").update(fs.readFileSync(src)).digest("hex").slice(0, 16);
fs.writeFileSync(path.join(dir, "lbm.wasm.ts"), `/** Vytváří scripts/cad-lbm-build.mjs z lbm.c – neupravovat ručně. */\nexport const LBM_SOURCE = "${sha}";\nexport const LBM_WASM =\n  "${wasm.toString("base64")}";\n`);
console.log(`lbm.wasm ${wasm.length} B, zdroj ${sha}`);
