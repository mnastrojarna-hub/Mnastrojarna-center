// Zkoušky v prohlížeči nesmějí na skutečné služby: kontext pustí jen na tento počítač a službu živého sdílení (Supabase
// Realtime) mu nahradí místní rozesílání zpráv v paměti zkoušky. Hlášení chyb končí tady. Platí pro HTTP i WebSocket.
//   const b = mistniSit(await chromium.launch(…));  // každý b.newContext(…) je pak odpojený od internetu
const MISTNI = (h) => h === '127.0.0.1' || h === 'localhost' || h === '[::1]';

/** rozesílání podle protokolu Phoenix, jak ho čte src/cad/live/realtime.ts */
class Rozhlas {
  constructor() { this.kanaly = new Map(); this.ref = 0; }
  kanal(t) { let k = this.kanaly.get(t); if (!k) this.kanaly.set(t, (k = new Map())); return k; }
  posli(t, event, payload, mimo) { for (const [w, c] of this.kanal(t)) if (w !== mimo) this.zprava(w, { topic: t, event, payload, ref: null, join_ref: c.join }); }
  zprava(w, m) { try { w.send(JSON.stringify(m)); } catch { /* spojení už je zavřené */ } }
  odejdi(w, t) {
    const c = this.kanal(t).get(w);
    if (!c) return;
    this.kanal(t).delete(w);
    if (c.meta) this.posli(t, 'presence_diff', { joins: {}, leaves: { [c.key]: { metas: [c.meta] } } });
  }
  konec(w) { for (const t of [...this.kanaly.keys()]) this.odejdi(w, t); }
  prijmi(w, text) {
    const m = JSON.parse(String(text));
    const ok = () => this.zprava(w, { topic: m.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: m.ref, join_ref: m.join_ref });
    const k = this.kanal(m.topic);
    if (m.event === 'heartbeat') return ok();
    if (m.event === 'phx_join') {
      const cfg = m.payload?.config ?? {};
      k.set(w, { key: cfg.presence?.key || `k${++this.ref}`, join: m.join_ref, ack: !!cfg.broadcast?.ack, self: !!cfg.broadcast?.self, meta: null });
      ok();
      const stav = {};
      for (const c of k.values()) if (c.meta) (stav[c.key] ??= { metas: [] }).metas.push(c.meta);
      return this.zprava(w, { topic: m.topic, event: 'presence_state', payload: stav, ref: null, join_ref: m.join_ref });
    }
    const c = k.get(w);
    if (!c) return;
    if (m.event === 'phx_leave') { this.odejdi(w, m.topic); return ok(); }
    if (m.event === 'broadcast') { this.posli(m.topic, 'broadcast', m.payload, c.self ? null : w); if (c.ack) ok(); return; }
    if (m.event !== 'presence') return;
    const stara = c.meta;
    c.meta = m.payload?.event === 'track' ? { ...m.payload.payload, phx_ref: `p${++this.ref}` } : null;
    this.posli(m.topic, 'presence_diff', { joins: c.meta ? { [c.key]: { metas: [c.meta] } } : {}, leaves: stara ? { [c.key]: { metas: [stara] } } : {} });
    ok();
  }
}

function mistniSit(b, { rozhlas = spolecny } = {}) {
  const novy = b.newContext.bind(b);
  b.newContext = async (o) => {
    const ctx = await novy(o);
    const spoje = new Set();
    let off = false;
    await ctx.addInitScript(() => { try { localStorage.setItem('mcad.report.url', `${location.origin}/__mcad_report`); } catch { /* stránka bez úložiště */ } });
    await ctx.route((u) => /^https?:$/.test(u.protocol) && !MISTNI(u.hostname), (r) => r.abort());
    await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
    await ctx.routeWebSocket((u) => !MISTNI(u.hostname), (w) => {
      if (off || !/\/realtime\/v1\/websocket$/.test(new URL(w.url()).pathname)) return void w.close({ code: 1001, reason: 'bez site' });
      spoje.add(w);
      w.onMessage((t) => rozhlas.prijmi(w, t));
      w.onClose(() => { spoje.delete(w); rozhlas.konec(w); });
    });
    // napodobené spojení výpadek sítě samo nepozná
    const sit = ctx.setOffline.bind(ctx);
    ctx.setOffline = async (v) => { off = v; await sit(v); if (v) for (const w of [...spoje]) { spoje.delete(w); rozhlas.konec(w); await w.close({ code: 1001, reason: 'vypadek' }).catch(() => {}); } };
    return ctx;
  };
  return b;
}
const spolecny = new Rozhlas();
module.exports = { mistniSit };
