/**
 * Příkazy z /cad/agent*.md doslova, od nuly (vlna 28, AG28-05): prázdná složka, prázdná mezipaměť npm, balík z našeho webu.
 *
 *   node e2e/cad-npx-web.e2e.cjs [složka webu, výchozí public] [--npm <cesta k npx-cli.js>] [--keep <složka>]
 *
 * Adresa www.mnastrojarna.cz se nikam nepřipojí: místní proxy ji vede na statický server nad složkou webu (vlastní
 * certifikát jen pro tento běh). Jiné adresy proxy odmítne a zapíše. Hlášení chyb jdou na 127.0.0.1:9.
 */
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(n) ? argv.splice(argv.indexOf(n), 2)[1] : undefined);
const npxCli = opt("--npm");
const keep = opt("--keep");
const WEB = path.resolve(argv[0] ?? path.join(__dirname, "..", "public"));
const HOST = "www.mnastrojarna.cz";
const tmp = keep ? path.resolve(keep) : fs.mkdtempSync(path.join(os.tmpdir(), "mcad-npx-"));
fs.mkdirSync(tmp, { recursive: true });

const cert = path.join(tmp, "cert.pem");
const key = path.join(tmp, "key.pem");
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", `/CN=${HOST}`, "-addext", `subjectAltName=DNS:${HOST}`, "-keyout", key, "-out", cert], { stdio: "ignore" });

const seen = [];
const refused = new Set();
const site = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (q, r) => {
  const f = path.join(WEB, path.normalize(decodeURIComponent(q.url.split("?")[0])));
  const st = f.startsWith(WEB) && fs.existsSync(f) && fs.statSync(f).isFile() ? fs.statSync(f) : null;
  const etag = st && `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const code = !st ? 404 : q.headers["if-none-match"] === etag ? 304 : 200;
  seen.push(`${q.method} ${q.url} ${code}`);
  r.writeHead(code, st ? { etag, "cache-control": "no-cache, max-age=0, must-revalidate", "content-type": "application/octet-stream" } : {});
  if (code === 200) fs.createReadStream(f).pipe(r);
  else r.end();
});
const proxy = http.createServer((q, r) => (refused.add(q.url), r.writeHead(502).end()));
proxy.on("connect", (q, sock) => {
  sock.on("error", () => sock.destroy());
  if (q.url !== `${HOST}:443`) {
    refused.add(q.url);
    return sock.end("HTTP/1.1 502 Bad Gateway\r\n\r\n");
  }
  const up = net.connect(site.address().port, "127.0.0.1", () => {
    sock.write("HTTP/1.1 200 OK\r\n\r\n");
    up.pipe(sock).pipe(up);
  });
  up.on("error", () => sock.destroy());
});
const listen = (s) => new Promise((ok) => s.listen(0, "127.0.0.1", ok));

/** první blok ```sh stránky = příkaz s větou, druhý = příkaz s JSON */
const commands = (page) => [...fs.readFileSync(path.join(WEB, "cad", page), "utf8").matchAll(/```sh\n([\s\S]*?)```/g)].map((m) => m[1].trim());

(async () => {
  await listen(site);
  await listen(proxy);
  const p = `http://127.0.0.1:${proxy.address().port}`;
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(npm_config_|.*proxy$)/i.test(k))), npm_config_cache: path.join(tmp, "npm"), npm_config_userconfig: path.join(tmp, "npmrc"), npm_config_update_notifier: "false", https_proxy: p, http_proxy: p, NODE_EXTRA_CA_CERTS: cert, npm_config_cafile: cert, MCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_REPORT_URL: "http://127.0.0.1:9/", LC_ALL: "C.UTF-8" };
  if (npxCli) {
    const bin = path.join(tmp, "bin");
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, "npx"), `#!/bin/sh\nexec "${process.execPath}" "${path.resolve(npxCli)}" "$@"\n`, { mode: 0o755 });
    env.PATH = `${bin}${path.delimiter}${env.PATH}`;
  }
  const sh = (cmd, cwd) =>
    new Promise((ok) => {
      const t = Date.now();
      let out = "";
      const c = spawn("bash", ["-c", cmd], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
      for (const s of [c.stdout, c.stderr]) s.on("data", (d) => (out += d));
      c.on("close", (code) => ok({ code, out, s: (Date.now() - t) / 1000 }));
    });
  let bad = 0;
  for (const page of ["agent.md", "agent.en.md", "agent.de.md"]) {
    if (page === "agent.md") fs.rmSync(env.npm_config_cache, { recursive: true, force: true });
    for (const [i, cmd] of commands(page).slice(0, 2).entries()) {
      const cwd = path.join(tmp, `${page}-${i}`);
      fs.rmSync(cwd, { recursive: true, force: true });
      fs.mkdirSync(cwd);
      const r = await sh(cmd, cwd);
      const files = fs.existsSync(path.join(cwd, "mcad-out")) ? fs.readdirSync(path.join(cwd, "mcad-out"), { recursive: true }).filter((f) => /\.(step|pdf|dxf)$/.test(f)) : [];
      const ok = r.code === 0 && files.length === 3;
      if (!ok) bad++;
      console.log(`${ok ? "OK " : "CHYBA"} ${page} příkaz ${i + 1}: kód ${r.code}, ${r.s.toFixed(1)} s, souborů ${files.length}${ok ? "" : `\n${r.out.slice(0, 1500)}`}`);
    }
  }
  console.log(`požadavky na web: ${seen.length}\n  ${[...new Set(seen)].join("\n  ")}\nodmítnuté adresy: ${[...refused].join(", ") || "žádné"}`);
  site.close();
  proxy.close();
  if (!keep) fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
})();
