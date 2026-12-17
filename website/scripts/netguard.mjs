// Síťová pojistka pro testy a zkoušky MNCADu.
// Použití: NODE_OPTIONS="--import ./scripts/netguard.mjs" npx vitest run …
// Povolí jen spojení na loopback (127.0.0.1, ::1, localhost). Vše ostatní odmítne
// a zapíše do NETGUARD_LOG (výchozí ./netguard.log). Testy ani zkoušky tak nikdy
// nepošlou nic do skutečné Supabase ani na produkci.
import net from "node:net";
import fs from "node:fs";

const LOG = process.env.NETGUARD_LOG || "netguard.log";
const LOOP = new Set(["127.0.0.1", "::1", "localhost", "0.0.0.0", "::ffff:127.0.0.1"]);

function hostOf(a) {
  if (!a) return "";
  if (typeof a === "string") {
    try { return new URL(a).hostname.replace(/^\[|\]$/g, ""); } catch { return a; }
  }
  if (a instanceof URL) return a.hostname.replace(/^\[|\]$/g, "");
  if (typeof a === "object") return String(a.host || a.hostname || "");
  return "";
}
function deny(host, how) {
  try { fs.appendFileSync(LOG, `${new Date().toISOString()} DENY ${how} ${host}\n`); } catch { /* ignore */ }
  return new Error(`netguard: spojení na ${host} zakázáno (jen loopback)`);
}
const allowed = (h) => !h || LOOP.has(h) || h.startsWith("127.");

const origConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const o = args[0];
  if (o && typeof o === "object" && o.path) return origConnect.apply(this, args); // unix socket
  const h = typeof o === "object" && o !== null ? hostOf(o) : typeof args[1] === "string" ? args[1] : "localhost";
  if (!allowed(h)) { const e = deny(h, "socket"); process.nextTick(() => this.destroy(e)); return this; }
  return origConnect.apply(this, args);
};

if (typeof globalThis.fetch === "function") {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const h = hostOf(typeof input === "object" && input && "url" in input ? input.url : input);
    if (!allowed(h)) throw deny(h, "fetch");
    return origFetch(input, init);
  };
}
