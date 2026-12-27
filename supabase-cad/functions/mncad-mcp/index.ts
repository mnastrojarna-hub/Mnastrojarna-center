// MNCAD – vzdálený MCP server (Supabase Edge Function v projektu CADu, vlna 27, PL26-01).
// Vlastní kód je ve website/src/cad/w27mcp; svazek `server.mjs` a `version.mjs` doplní
// `node website/scripts/cad-mcp-remote-build.mjs --fn <tato složka>` (dělá to workflow „MNCAD MCP deploy“).
// Funkce je veřejná („Verify JWT“ vypnuto) a nemá žádné tajné údaje: neumí číst databázi ani soubory.
import { makeServer } from "./server.mjs";
import version from "./version.mjs";

const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
Deno.serve(makeServer({ version, ...(runtime ? { waitUntil: (p: Promise<unknown>) => runtime.waitUntil(p) } : {}) }));
