// Síťová pojistka pro testy a zkoušky MNCADu.
// Použití: NODE_OPTIONS="--import ./scripts/netguard.mjs" npx vitest run …
// Povolí jen spojení na loopback (127.0.0.1, ::1, localhost) a proxy tunel (HTTP CONNECT) jen na loopback. Vše ostatní odmítne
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

// kolo 19 (hlaseni, N19-01b): proxy tunel. Spojení na loopback proxy (HTTPS_PROXY=127.0.0.1:…) je povolené, ale
// požadavek `CONNECT host:port` by přes ni vedl ven (NODE_USE_ENV_PROXY=1, undici ProxyAgent, https-proxy-agent).
// První zápis do každého soketu se prohlédne: CONNECT na jiný než loopback cíl se odmítne a zapíše do logu.
const CONNECT_RE = /^CONNECT\s+(\[[^\]]+\]|[^\s:]+)(?::\d+)?\s/i;
const CHECKED = Symbol("netguard.checked");
const origWrite = net.Socket.prototype.write;
net.Socket.prototype.write = function (chunk, ...rest) {
  if (!this[CHECKED] && chunk != null && chunk.length) {
    this[CHECKED] = true;
    const head = typeof chunk === "string" ? chunk.slice(0, 300) : Buffer.isBuffer(chunk) || chunk instanceof Uint8Array ? Buffer.from(chunk.buffer, chunk.byteOffset, Math.min(chunk.length, 300)).toString("latin1") : "";
    const m = CONNECT_RE.exec(head);
    if (m) {
      const h = m[1].replace(/^\[|\]$/g, "").toLowerCase();
      if (!allowed(h)) {
        const e = deny(h, "connect");
        process.nextTick(() => this.destroy(e));
        return false;
      }
    }
  }
  return origWrite.call(this, chunk, ...rest);
};

if (typeof globalThis.fetch === "function") {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const h = hostOf(typeof input === "object" && input && "url" in input ? input.url : input);
    if (!allowed(h)) throw deny(h, "fetch");
    return origFetch(input, init);
  };
  // kolo 19: značka pro pojistku vývojové kopie (src/cad/w25hlaseni19/dev-copy-state.ts – skutečný, ne podvržený fetch)
  Object.defineProperty(globalThis.fetch, Symbol.for("mncad.netguard"), { value: true });
}
