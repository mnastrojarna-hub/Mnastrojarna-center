// Záložka MCAD v CRM (AD28-01 až 04, 07) klikáním na PC i telefonu proti skutečné migraci databáze licencí a sestavenému CRM.
// Databázi CRM nahrazuje malá brána, která zná jen profily tří umělých lidí (správce, obchodník, plný přístup).
//   npx next build && node tools/e2e/mncad.cjs [složka na snímky]      (sestavit s NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3531)
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createHmac } = require("node:crypto");
const { chromium } = require("playwright");
const { fakeBilling } = require("../../website/e2e/lib/fake-billing.cjs");
const ROOT = path.resolve(__dirname, "../..");
const SHOTS = process.argv[2];
const [DB, PORT, SECRET] = [3531, 3532, "zkusebni-tajemstvi-jen-pro-mistni-beh-0123456789"];
const URL_ = `http://127.0.0.1:${PORT}`;
const LIDE = {
  spravce: { id: "00000000-0000-4000-8000-000000000001", email: "spravce@example.test", role: "super_admin" },
  obchodnik: { id: "00000000-0000-4000-8000-000000000002", email: "obchodnik@example.test", role: "obchodnik" },
  zamestnanec: { id: "00000000-0000-4000-8000-000000000003", email: "zamestnanec@example.test", role: "zamestnanec" },
  plny: { id: "00000000-0000-4000-8000-000000000004", email: "plny@example.test", role: "obchodnik", full_access: true },
};
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok: " : "FAIL: ") + m); if (!c) bad++; };

const db = http.createServer((q, s) => {
  const u = new URL(q.url, "http://x");
  let rows = [];
  if (u.pathname === "/rest/v1/profiles") {
    const id = u.searchParams.get("id")?.replace("eq.", "");
    rows = Object.values(LIDE).filter((p) => !id || p.id === id).map((p) => ({ full_access: false, ...p, full_name: p.email.split("@")[0], active: true, ai_access: false }));
  }
  const one = /pgrst\.object/.test(q.headers.accept ?? "");
  if (one && !rows.length) return s.writeHead(406, { "content-type": "application/json" }).end('{"code":"PGRST116","message":"0 rows"}');
  s.writeHead(200, { "content-type": "application/json", "content-range": `0-0/${rows.length}` }).end(q.method === "HEAD" ? undefined : JSON.stringify(u.pathname.includes("/rpc/") ? null : one ? rows[0] : rows));
});
const cookie = (p) => {
  const b = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 7200;
  const body = `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: p.id, email: p.email, role: "authenticated", aud: "authenticated", exp })}`;
  const access_token = `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`;
  return { name: "sb-127-auth-token", url: URL_, value: `base64-${b({ access_token, refresh_token: "r", expires_at: exp, expires_in: 7200, token_type: "bearer", user: { id: p.id, email: p.email } })}` };
};

(async () => {
  const srv = await fakeBilling();
  srv.migrate();
  await new Promise((r) => db.listen(DB, "127.0.0.1", r));
  let crm;
  let out = "";
  const start = async (env) => {
    crm = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-p", String(PORT), "-H", "127.0.0.1"], {
      cwd: ROOT, env: { ...process.env, NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "zkouska", SUPABASE_SECRET_KEY: "zkouska", SUPABASE_JWT_SECRET: SECRET, MNCAD_DB_URL: srv.url, ...env },
    });
    for (const x of [crm.stdout, crm.stderr]) x.on("data", (d) => (out += d));
    for (let i = 0; i < 120 && !(await fetch(`${URL_}/login`).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 500));
  };
  const stop = () => new Promise((r) => { crm.once("exit", r); crm.kill(); });
  process.on("exit", () => crm?.kill());
  const b = await chromium.launch();
  const otevri = async (kdo, opts = {}) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], ...opts }); await c.addCookies([cookie(LIDE[kdo])]); const p = await c.newPage(); p.setDefaultTimeout(15000); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e))); return p; };
  try {
    await start({ MNCAD_ADMIN_KEY: "" });
    let p = await otevri("spravce");
    await p.goto(`${URL_}/mncad`);
    ok(/MNCAD_ADMIN_KEY/.test(await p.locator("[data-mncad-error]").innerText()), "bez klíče správy stránka řekne, co doplnit");
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/crm-00-bez-klice.png` });
    await p.context().close();
    await stop();
    // počítadlo používání: malá náhrada webu, která chce klíč v hlavičce
    const pocitadlo = http.createServer((q, s) => {
      const d = new Date().toISOString().slice(0, 10);
      const v = (lide, agenti, navstevy) => ({ lide, agenti, navstevy });
      s.writeHead(q.headers["x-klic"] === "k".repeat(40) ? 200 : 403, { "content-type": "application/json" });
      s.end(JSON.stringify({ od: "2026-12-30", dnes: { d, t: "2026-W53", m: d.slice(0, 7) }, d: { [d]: v(7, 3, 41) }, t: { "2026-W53": v(19, 5, 90) }, m: { [d.slice(0, 7)]: v(23, 6, 120) } }));
    });
    await new Promise((r) => pocitadlo.listen(3533, "127.0.0.1", r));
    pocitadlo.unref();
    await start({ MNCAD_ADMIN_KEY: srv.adminKey(), MCAD_POCITADLO_URL: "http://127.0.0.1:3533/", MCAD_POCITADLO_KLIC: `https://www.mnastrojarna.cz/cad/pocitadlo/#${"k".repeat(40)}\n` });

    for (const kdo of ["obchodnik", "zamestnanec", "plny"]) {
      srv.log.length = 0;
      p = await otevri(kdo);
      await p.goto(`${URL_}/`);
      const odkaz = await p.locator('a[href="/mncad"]').count();
      await p.goto(`${URL_}/mncad`);
      ok(!odkaz && !(await p.locator("[data-mncad]").count()) && !srv.log.length, `${kdo}: v nabídce není, přímá adresa neotevře (skončil na ${new URL(p.url()).pathname}) a na databázi licencí nejde žádný dotaz`);
      await p.context().close();
    }

    for (const kind of ["pc", "tel"]) {
      const N = kind === "pc" ? "Ukázková s.r.o." : "Mobilní s.r.o.";
      p = await otevri("spravce", kind === "tel" ? { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {});
      const shot = async (n) => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/crm-${kind}-${n}.png` }); } };
      const klik = async (l) => { await l.scrollIntoViewIfNeeded(); await (kind === "tel" ? l.tap() : l.click()); };
      const btn = (name, s = p) => s.getByRole("button", { name, exact: typeof name === "string" }).first();
      const hotovo = async (l) => { await klik(l); await p.getByRole("dialog").waitFor({ state: "detached" }); };
      const karta = (n) => klik(p.getByRole("tab", { name: n }));
      const siroke = async (n) => { const v = await p.evaluate(() => { const m = document.querySelector("main") ?? document.body; return [m.scrollWidth - m.clientWidth, document.documentElement.scrollWidth - innerWidth]; }); ok(v[0] <= 1 && v[1] <= 1, `${kind} ${n}: nepřetéká do šířky (${v})`); };
      await p.goto(`${URL_}/mncad`);
      await p.locator("[data-mncad]").waitFor();
      if (kind === "pc") ok((await p.locator('a[href="/mncad"]').count()) > 0, "správce má záložku v nabídce");
      ok((await p.locator('[data-mncad-switch="off"]').count()) === 1, `${kind}: vypínač je na začátku vypnutý`);
      await shot("01-vypnuto"); await siroke("firmy");

      await karta("Kdo používá");
      const pouziti = await p.locator('[data-mcad-usage="ok"]').innerText();
      ok(/\b7\b/.test(pouziti) && /19/.test(pouziti) && /Web jen otevřelo: 41/.test(pouziti), `${kind}: kdo MCAD používá (dnes, týden, měsíc)`);
      await shot("01b-pouzivani"); await siroke("používání");

      await karta("Ceny");
      const ucet = p.locator('[data-f="account"]');
      await ucet.fill("19-2000145398/0800");
      ok(/nesedí/.test(await p.locator('[data-mncad] [role="alert"]').innerText()) && (await btn("Uložit").isDisabled()), `${kind}: překlep v čísle účtu nejde uložit`);
      await ucet.fill("19-2000145399/0800");
      if (kind === "pc") { await klik(btn("Uložit")); await p.waitForTimeout(700); }
      const cena = p.locator('[data-mncad-price="firma"]');
      await cena.locator("input").fill(kind === "pc" ? "1000,50" : "1000.5");
      if (kind === "pc") { await klik(btn("Uložit", cena)); await p.waitForTimeout(700); }
      ok(srv.sql("select month_price from cad_billing_private.plans where code = 'firma'") === "100050" && srv.sql("select account from cad_billing_private.settings") === "CZ6508000000192000145399", `${kind}: účet a cena jsou v databázi`);
      await shot("02-ceny"); await siroke("ceny");

      await karta("Firmy");
      await klik(btn("Nová licence"));
      const f = p.locator("[data-mncad-new]");
      await f.locator('[data-f="name"]').fill(N);
      await f.locator('[data-f="email"]').fill("firma@example.test");
      await f.locator('[data-f="seats"]').fill("3");
      await shot("03-nova-licence"); await siroke("nová licence");
      await klik(btn("Vydat licenci a klíč"));
      const klic = await p.locator("[data-mncad-key]").getAttribute("data-mncad-key");
      ok(/^MN-/.test(klic), `${kind}: klíč se ukáže po založení firmy`);
      await shot("04-klic"); await siroke("klíč");
      await klik(btn("Kopírovat klíč s návodem"));
      ok((await p.evaluate(() => navigator.clipboard.readText())).includes(klic), `${kind}: návod s klíčem jde zkopírovat`);
      await klik(btn("Mám uloženo, zavřít"));
      await p.reload(); await p.locator("[data-mncad]").waitFor();
      ok(!(await p.content()).includes(klic) && !(await p.content()).includes(srv.adminKey()), `${kind}: firemní klíč se podruhé neukáže a klíč správy ve stránce není`);

      // člověk se připojí klíčem stejnou cestou jako v MCADu
      const user = `${kind}@example.test`;
      const uid = srv.sql(`insert into auth.users values (gen_random_uuid(), '${user}', now(), 'x') returning id`);
      srv.sql("update cad_billing_private.settings set enabled = true");
      srv.sql(`begin; set local request.jwt.claim.sub = '${uid}'; select public.cad_billing_join('${klic}'); commit`);
      srv.sql("update cad_billing_private.settings set enabled = false");
      await p.reload();
      const r = p.locator(`[data-mncad-firm="${N}"]`);
      const rozbal = () => klik(r.locator("button[aria-expanded]").first());
      await rozbal();
      const clovek = r.locator(`[data-mncad-person="${user}"]`);
      await klik(clovek.getByRole("checkbox"));
      await p.waitForTimeout(900);
      ok(srv.sql(`select pays from cad_billing_private.members where user_id = '${uid}'`) === "t", `${kind}: kontakt pro platby určí správce`);

      await r.locator('[data-f="months"]').fill("1");
      await klik(btn("Vystavit výzvu", r));
      await r.locator("[data-mncad-request]").waitFor();
      const vs = await r.locator("[data-mncad-request]").getAttribute("data-mncad-request");
      ok(/čeká 1.210,61/.test(await r.innerText()), `${kind}: výzva s DPH čeká na zaplacení`);
      await shot("05-firma"); await siroke("firma");
      if (SHOTS) { await r.locator("section").last().scrollIntoViewIfNeeded(); await shot("06-firma-platby"); }

      await karta(/^Platby/);
      const den = srv.sql("select cad_billing_private.today()").split("-").reverse().join(".");
      const csv = `"ID pohybu";"Datum";"Objem";"Měna";"Název protiúčtu";"VS"\r\n"${kind}1";"${den}";"1210,61";"CZK";"Tajný plátce";"${vs}"\r\n"${kind}2";"${den}";"33,00";"CZK";"Cizí";"${vs}9"\r\n"${kind}3";"${den}";"55,00";"CZK";"Cizí";""\r\n`;
      const [ch] = await Promise.all([p.waitForEvent("filechooser"), klik(btn("Vybrat výpis…"))]);
      await ch.setFiles({ name: "vypis.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
      await p.locator('[data-mncad-move="pays"]').waitFor();
      await klik(btn(/Ukázat i ostatní platby/));
      await p.locator('[data-mncad-move="other"] input').first().check();
      await shot("07-vypis"); await siroke("výpis");
      const req = p.waitForRequest((x) => x.method() === "POST");
      await klik(btn(/Odeslat platby/));
      ok(!/plátce/i.test((await req).postData()), `${kind}: jméno plátce z prohlížeče neodejde`);
      await p.locator("[data-mncad-done]").waitFor();
      await p.locator('[data-mncad-unmatched="1"]').waitFor();
      ok(/Spárováno 1, k ručnímu přiřazení 1/.test(await p.locator("[data-mncad-done]").innerText()), `${kind}: platba se spárovala, cizí čeká`);
      await shot("08-nesparovane");
      await klik(btn("Nepatří sem", p.locator("[data-mncad-payment]")));
      await hotovo(btn("Nepatří sem", p.getByRole("dialog")));
      // spletené přiřazení: vrátit a znovu přiřadit
      const stav = () => srv.sql(`select plan || ' ' || coalesce(paid_until::text, '-') from cad_billing_private.firms where name = '${N}'`);
      const zaplaceno = stav();
      const radek = p.locator("[data-mncad-matched] li", { hasText: N });
      await klik(btn("Vrátit…", radek));
      await shot("08b-vratit"); await siroke("přiřazené platby");
      await hotovo(btn("Vrátit", p.getByRole("dialog")));
      await p.locator('[data-mncad-unmatched="1"]').waitFor();
      ok(/ -$/.test(stav()) && /přiřazení jsi vrátil/.test(await p.locator("[data-mncad-payment]").innerText()), `${kind}: vrácená platba čeká a firma zase nemá zaplaceno`);
      await klik(btn("Přiřadit", p.locator("[data-mncad-payment]")));
      await p.locator('[data-mncad-unmatched="0"]').waitFor();
      ok(stav() === zaplaceno, `${kind}: po novém přiřazení platí totéž období`);
      await karta("Firmy");
      ok((await r.getAttribute("data-state")) === "active", `${kind}: firma je zaplacená`);

      if (!(await r.locator("section").count())) await rozbal();
      await klik(btn("Zablokovat…", r));
      await klik(btn("Zablokovat", p.getByRole("dialog")));
      ok(/důvod/i.test(await p.getByRole("dialog").locator('[role="alert"]').innerText()), `${kind}: bez důvodu zablokovat nejde`);
      await p.getByRole("dialog").locator("input").fill("zkouška blokace");
      await shot("09-zablokovat");
      await hotovo(btn("Zablokovat", p.getByRole("dialog")));
      await p.locator(`[data-mncad-firm="${N}"][data-state="blocked"]`).waitFor();
      await klik(btn("Odblokovat…", r)); await hotovo(btn("Odblokovat", p.getByRole("dialog")));
      await r.locator('[data-f="mode"]').selectOption("ever");
      await r.locator('[data-f="plan"]').first().selectOption("bez-omezeni");
      await klik(btn("Uložit licenci", r));
      await p.waitForFunction((n) => /bez konce/.test(document.querySelector(`[data-mncad-firm="${n}"] button`)?.textContent ?? ""), N);
      ok(srv.sql(`select granted_until from cad_billing_private.firms where name = '${N}'`) === "infinity", `${kind}: licence bez konce a bez omezení (pro majitele)`);
      await klik(btn("Nový klíč…", r)); await hotovo(btn("Vydat klíč", p.getByRole("dialog")));
      const novy = await p.locator("[data-mncad-key]").getAttribute("data-mncad-key");
      ok(novy !== klic, `${kind}: nový klíč nahradil starý`);
      await klik(btn("Mám uloženo, zavřít"));
      await klik(btn("Zrušit klíč…", r)); await hotovo(btn("Zrušit klíč", p.getByRole("dialog")));
      await r.getByText("Firma nemá platný klíč").waitFor();
      ok(true, `${kind}: klíč jde zrušit`);
      await klik(btn("Odebrat", clovek)); await hotovo(btn("Odebrat", p.getByRole("dialog")));
      await clovek.waitFor({ state: "detached" });
      ok(srv.sql(`select count(*) from auth.users where id = '${uid}'`) === "1", `${kind}: člověka jde odebrat, účet mu zůstane`);

      await klik(btn("Zapnout…"));
      await shot("10-zapnout");
      const akce = p.waitForRequest((x) => x.method() === "POST" && !!x.headers()["next-action"]);
      await hotovo(btn("Zapnout", p.getByRole("dialog")));
      await p.locator('[data-mncad-switch="on"]').waitFor();
      ok(srv.sql("select public.cad_billing_on()") === "t", `${kind}: hlavní vypínač zapíná`);
      if (kind === "pc") {
        const { headers, body } = { headers: (await akce).headers(), body: (await akce).postData() };
        srv.sql("update cad_billing_private.settings set enabled = false");
        for (const kdo of ["obchodnik", "zamestnanec", "plny", "spravce"]) {
          const c = cookie(LIDE[kdo]);
          const r2 = await fetch(`${URL_}/mncad`, { method: "POST", body, redirect: "manual", headers: { "next-action": headers["next-action"], "content-type": headers["content-type"], accept: "text/x-component", origin: URL_, cookie: `${c.name}=${c.value}` } });
          const t = await r2.text();
          const on = srv.sql("select public.cad_billing_on()") === "t";
          // správce stejným požadavkem projde – jinak by odmítnutí ostatních nic nedokazovalo
          ok(kdo === "spravce" ? on : !on && /nemáš oprávnění/.test(t), `stejný požadavek poslaný přímo, ${kdo}: ${on ? "projde" : "odmítnut"}`);
        }
      }
      await karta("Provoz"); await p.locator("[data-mncad-health]").waitFor(); await shot("11-provoz"); await siroke("provoz");
      await karta("Záznam");
      const log = await p.locator("[data-mncad-log]").innerText();
      ok(/spravce@example\.test/.test(log) && /hlavní vypínač/.test(log) && /zablokování/.test(log), `${kind}: záznam říká kdo, kdy a co`);
      await shot("12-zaznam"); await siroke("záznam");
      await klik(btn("Vypnout…")); await hotovo(btn("Vypnout", p.getByRole("dialog")));
      await p.locator('[data-mncad-switch="off"]').waitFor();
      ok(srv.sql("select public.cad_billing_on()") === "f" && !p.errs.length, `${kind}: vypínač vypíná, stránka bez chyb ${p.errs}`);
      srv.st.down = true;
      await p.reload();
      ok(/neodpovídá/.test(await p.locator("[data-mncad-error]").innerText()), `${kind}: výpadek databáze řekne slovy`);
      srv.st.down = false;
      await p.context().close();
    }
    ok(!out.includes(srv.adminKey()), "klíč správy se neobjevil ve výpisu serveru");
  } catch (e) {
    ok(false, String(e.stack ?? e).slice(0, 900));
    const p = b.contexts().at(-1)?.pages()[0];
    if (p && SHOTS) await p.screenshot({ path: `${SHOTS}/crm-chyba.png` });
    console.log(out.slice(-1500));
  }
  await b.close();
  srv.close();
  console.log(bad ? `CHYB: ${bad}` : "vše v pořádku");
  process.exit(bad ? 1 : 0);
})();
