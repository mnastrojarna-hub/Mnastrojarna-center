/**
 * MCAD pro Claude Desktop: spustí přibalený MCP server MCADu ve složce zakázek zvolené v nastavení rozšíření.
 * Desktop nemá projekt, server by jinak startoval ve složce aplikace, kam se nedá zapisovat.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const want = process.env.MCAD_DESKTOP_DIR;
const dir = want && !want.includes("${") ? want : path.join(os.homedir(), "Documents", "MCAD");
fs.mkdirSync(dir, { recursive: true });
process.chdir(dir);
const bundle = path.join(path.dirname(fileURLToPath(import.meta.url)), "mcad.mjs");
process.argv = [process.argv[0], bundle, "mcp", "--out", "mcad-out"];
await import(pathToFileURL(bundle).href);
