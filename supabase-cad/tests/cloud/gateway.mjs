// Náhrada brány Supabase pro místní zkoušku: veřejný klíč vymění za přihlášení `anon` a rozdělí cesty na PostgREST a Storage.
import http from "node:http";
const { ANON, ST, RS, GW } = process.env;
http
  .createServer((q, r) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*, authorization, apikey, content-type, x-upsert", "access-control-allow-methods": "*" };
    if (q.method === "OPTIONS") return r.writeHead(204, cors).end();
    const m = /^\/(rest|storage)\/v1(\/.*)$/.exec(q.url ?? "");
    if (!m) return r.writeHead(404).end();
    const headers = { ...q.headers, authorization: `Bearer ${ANON}`, "cf-connecting-ip": q.headers["x-test-ip"] ?? "192.0.2.1" };
    delete headers.host;
    const u = http.request({ host: "127.0.0.1", port: m[1] === "rest" ? RS : ST, path: m[2], method: q.method, headers }, (a) => {
      console.log(q.method, q.url, a.statusCode);
      r.writeHead(a.statusCode ?? 502, { ...a.headers, ...cors });
      a.pipe(r);
    });
    u.on("error", (e) => r.writeHead(502, cors).end(e.message));
    q.pipe(u);
  })
  .listen(Number(GW), "127.0.0.1");
