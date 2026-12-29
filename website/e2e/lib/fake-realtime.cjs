// Vlna 26 (M26-01): místní náhrada Supabase Realtime pro e2e a testy (Phoenix kanály, JSON vsn 1.0.0) – bez závislosti.
// Umí jen to, co používá src/cad/live/realtime.ts: phx_join/leave, broadcast, presence (track/untrack, state/diff), heartbeat.
// `drop()` = výpadek (spojení zavře a nová odmítá), `up()` = návrat. Samostatně: node e2e/lib/fake-realtime.cjs [port]
const http = require("node:http");
const crypto = require("node:crypto");

function frame(text) {
  const b = Buffer.from(text);
  const h = b.length < 126 ? Buffer.from([0x81, b.length]) : b.length < 65536 ? Buffer.from([0x81, 126, b.length >> 8, b.length & 255]) : Buffer.alloc(10);
  if (b.length >= 65536) {
    h[0] = 0x81;
    h[1] = 127;
    h.writeBigUInt64BE(BigInt(b.length), 2);
  }
  return Buffer.concat([h, b]);
}
function start(port = 0) {
  const topics = new Map(); // téma → Map(spojení → {key, joinRef, meta})
  const conns = new Set();
  const stats = { broadcasts: 0, joins: 0 };
  let down = false;
  let refs = 0;
  const srv = http.createServer((_q, r) => (r.writeHead(404), r.end()));
  const push = (c, topic, event, payload, ref = null, joinRef) => c.writable && c.write(frame(JSON.stringify({ topic, event, payload, ref, ...(joinRef ? { join_ref: joinRef } : {}) })));
  const metas = (m) => (m.meta ? { [m.key]: { metas: [m.meta] } } : {});
  const leave = (c, topic) => {
    const t = topics.get(topic);
    const m = t?.get(c);
    if (!m) return;
    t.delete(c);
    if (m.meta) for (const x of t.keys()) push(x, topic, "presence_diff", { joins: {}, leaves: metas(m) });
    if (!t.size) topics.delete(topic);
  };
  const onMsg = (c, s) => {
    const m = JSON.parse(s);
    const ok = (response = {}) => m.ref && push(c, m.topic, "phx_reply", { status: "ok", response }, m.ref, m.join_ref);
    if (m.topic === "phoenix") return ok();
    if (m.event === "phx_join") {
      stats.joins++;
      const t = topics.get(m.topic) ?? topics.set(m.topic, new Map()).get(m.topic);
      t.set(c, { key: m.payload?.config?.presence?.key || String(++refs), meta: null });
      ok({ postgres_changes: [] });
      const state = {};
      for (const x of t.values()) if (x.meta) (state[x.key] ??= { metas: [] }).metas.push(x.meta);
      return push(c, m.topic, "presence_state", state);
    }
    const t = topics.get(m.topic);
    const me = t?.get(c);
    if (!me) return;
    if (m.event === "phx_leave") return leave(c, m.topic), ok();
    if (m.event === "broadcast") {
      stats.broadcasts++;
      for (const x of t.keys()) if (x !== c) push(x, m.topic, "broadcast", m.payload);
      return ok();
    }
    if (m.event === "presence") {
      const leaves = metas(me);
      me.meta = m.payload.event === "track" ? { ...m.payload.payload, phx_ref: `F${++refs}` } : null;
      for (const x of t.keys()) push(x, m.topic, "presence_diff", { joins: metas(me), leaves });
      ok();
    }
  };
  srv.on("upgrade", (q, c) => {
    if (down) return c.destroy();
    const acc = crypto.createHash("sha1").update(q.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    c.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acc}\r\n\r\n`);
    conns.add(c);
    let buf = Buffer.alloc(0);
    let parts = [];
    c.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 2) {
        const fin = buf[0] & 0x80;
        const op = buf[0] & 15;
        let n = buf[1] & 127;
        let at = 2;
        if (n === 126) {
          if (buf.length < 4) return;
          n = buf.readUInt16BE(2);
          at = 4;
        } else if (n === 127) {
          if (buf.length < 10) return;
          n = Number(buf.readBigUInt64BE(2));
          at = 10;
        }
        if (buf.length < at + 4 + n) return;
        const mask = buf.subarray(at, at + 4);
        const data = Buffer.from(buf.subarray(at + 4, at + 4 + n));
        for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
        buf = buf.subarray(at + 4 + n);
        if (op === 8) return c.end();
        if (op === 9) c.write(Buffer.concat([Buffer.from([0x8a, data.length]), data]));
        if (op <= 2) {
          parts.push(data);
          if (fin) {
            const s = Buffer.concat(parts).toString("utf8");
            parts = [];
            onMsg(c, s);
          }
        }
      }
    });
    const gone = () => {
      conns.delete(c);
      for (const t of [...topics.keys()]) leave(c, t);
    };
    c.on("close", gone);
    c.on("error", gone);
  });
  return new Promise((r) =>
    srv.listen(port, "127.0.0.1", () =>
      r({
        port: srv.address().port,
        url: `http://127.0.0.1:${srv.address().port}`,
        stats,
        drop: () => ((down = true), [...conns].forEach((c) => c.destroy())),
        up: () => (down = false),
        close: () => ([...conns].forEach((c) => c.destroy()), srv.close()),
      }),
    ),
  );
}
module.exports = { start };
if (require.main === module) start(Number(process.argv[2]) || 0).then((s) => console.log(s.url));
