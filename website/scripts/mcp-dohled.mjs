// Dohled nad veřejným MCP (AG28-09): initialize, tools/list a kontrola zápisu zkušební desky. Nic neukládá ani nehlásí.
// node scripts/mcp-dohled.mjs [adresa …]   → řádek JSON za každou adresu, návratový kód 1 při poruše
const URLS = process.argv.slice(2).length ? process.argv.slice(2) : ["https://www.mnastrojarna.cz/mcp"];
// nástroje, bez kterých plugin neslouží; přesný počet se mezi sloučením a nasazením liší a hlásil by falešnou poruchu
const MUSI = ["hledat", "kontrola_zapisu", "export_manufacturing_package", "stav", "simulate_flow"];
const DESKA = 'nový díl "Deska"\nkvádr 100 60 12\ndíra 20 skrz v 50 30';

async function rpc(url, id, method, params) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method}: HTTP ${r.status} (x-request-id ${r.headers.get("x-request-id") ?? r.headers.get("sb-request-id") ?? "-"})`);
  const d = JSON.parse(text.startsWith("{") ? text : (/^data: (.*)$/m.exec(text)?.[1] ?? "null"));
  if (d?.error || !d?.result) throw new Error(`${method}: ${JSON.stringify(d?.error ?? text.slice(0, 200))}`);
  return d.result;
}

async function jednou(url) {
  const t0 = Date.now();
  const init = await rpc(url, 1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "mcad-dohled", version: "1" } });
  const { tools } = await rpc(url, 2, "tools/list", {});
  const chybi = MUSI.filter((n) => !tools.some((t) => t.name === n));
  if (chybi.length) throw new Error(`tools/list: chybí ${chybi.join(", ")} (nástrojů ${tools.length})`);
  const c = await rpc(url, 3, "tools/call", { name: "kontrola_zapisu", arguments: { script: DESKA } });
  const text = c.content?.[0]?.text ?? "";
  if (c.isError || !/\bcmd=ok\b/.test(text)) throw new Error(`kontrola_zapisu: ${text.slice(0, 200)}`);
  return { version: init.serverInfo?.version, tools: tools.length, ms: Date.now() - t0 };
}

let bad = 0;
for (const url of URLS) {
  let err = "";
  // tři pokusy po 20 s: krátké zakolísání sítě není výpadek
  for (let i = 1; i <= 3; i++) {
    try {
      console.log(JSON.stringify({ ok: true, at: new Date().toISOString(), url, attempt: i, ...(await jednou(url)) }));
      err = "";
      break;
    } catch (e) {
      err = e instanceof Error ? e.message + (e.cause ? ` (${e.cause.code ?? e.cause.message})` : "") : String(e);
      if (i < 3) await new Promise((r) => setTimeout(r, 20_000));
    }
  }
  if (err) {
    bad++;
    console.log(JSON.stringify({ ok: false, at: new Date().toISOString(), url, error: err }));
  }
}
process.exitCode = bad ? 1 : 0;
