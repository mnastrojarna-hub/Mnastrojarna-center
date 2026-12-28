/** Vlna 28 (TA28-02, TA28-03): QR platba, slova ke stavům, vypínač čtený za běhu a přihlášení. Všechny údaje jsou umělé. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../i18n";
import { billingText, BillingError, billingSnap, dropMailLink, loadMe, startBilling, takeMailLink, type BillingMe, type BillingState } from "./api";
import { kernelFailMark, kernelFailsSince } from "../w28hlaseni/kernel-fails";
import { AUTH_STASH_KEY } from "../share-code";
import { billingConfig, SESSION_KEY } from "./config";
import { accountText, spayd } from "./spayd";
import { dayText, moneyText, stateLabel, stateText } from "./state";

describe("číslo účtu a QR platba", () => {
  it("IBAN → české číslo", () => expect(accountText("CZ6508000000192000145399")).toBe("19-2000145399/0800")); // příklad z normy
  it("SPAYD: částka s tečkou a dvěma místy, symbol, koruny", () => {
    expect(spayd("CZ6508000000192000145399", 121050, 2800001)).toBe("SPD*1.0*ACC:CZ6508000000192000145399*AM:1210.50*CC:CZK*X-VS:2800001*MSG:MNCAD 2800001");
  });
});

const STATES: BillingState[] = ["unpaid", "grace", "blocked", "trial", "active", "free"];
describe("stavy a texty", () => {
  afterEach(() => setLang("cs"));
  const me: BillingMe = { enabled: true, until: "2027-01-31", paid_until: "2027-01-17", blocked_reason: "zkouška." };
  it("všech šest stavů má název i větu, ve všech jazycích jinou", () => {
    for (const l of ["cs", "en", "de"] as const) {
      setLang(l);
      expect(new Set(STATES.map(stateLabel)).size).toBe(6);
      expect(new Set(STATES.map((state) => stateText({ ...me, state }))).size).toBe(6);
    }
  });
  it("den a částka podle jazyka", () => {
    expect(dayText("2027-01-31").replace(/\s/g, "")).toBe("31.1.2027");
    expect(moneyText(121050).replace(/\s/g, " ")).toBe("1 210,50 Kč");
    expect(moneyText(121000).replace(/\s/g, " ")).toBe("1 210 Kč");
    expect(stateText({ ...me, state: "blocked" })).toContain("Důvod: zkouška. Vaše");
  });
  it("licence bez konce; hlášky databáze se překládají slovníkem", () => {
    expect(stateText({ ...me, until: null, state: "active" })).toBe("Platí bez časového omezení.");
    setLang("en");
    expect(billingText(new BillingError("db", "42501", "Nejdřív se přihlaste"))).not.toMatch(/přihlaste/);
  });
});

describe("vypínač a přihlášení", () => {
  const g = globalThis as Record<string, unknown>;
  let stop = () => undefined as void;
  const mem = new Map<string, string>();
  const doc = { hidden: false, addEventListener: () => undefined, removeEventListener: () => undefined };
  const page = (origin: string) => {
    vi.stubGlobal("location", { origin, search: "", pathname: "/cad" });
    vi.stubGlobal("document", doc);
    vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) });
  };
  const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  afterEach(() => {
    stop();
    mem.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete g.__mncadBilling;
  });
  it("na místním počítači se nikam neptá a cizí adresu zkoušky nevezme; na webu ano", () => {
    expect(billingConfig()).toBeNull();
    page("http://127.0.0.1:3000");
    expect(billingConfig()).toBeNull();
    g.__mncadBilling = "https://example.test";
    expect(billingConfig()).toBeNull();
    page("https://www.example.test");
    expect(billingConfig()?.url).toMatch(/supabase/);
  });
  it("změna se pozná do minuty oběma směry; výpadek = vypnuto do minuty, přihlášení v prohlížeči zůstane", async () => {
    vi.useFakeTimers();
    page("http://127.0.0.1:3000");
    g.__mncadBilling = "http://127.0.0.1:1";
    mem.set(SESSION_KEY, JSON.stringify({ access: "a", refresh: "r", exp: Date.now() + 9e6, email: "x@example.test" }));
    const ans: { on: boolean | 404 | null } = { on: false };
    const f = vi.fn(async (u: string) => {
      if (ans.on === null) throw new TypeError("offline");
      if (ans.on === 404) return new Response("{}", { status: 404 });
      return new Response(u.endsWith("cad_billing_on") ? String(ans.on) : '{"enabled":true,"state":"active"}');
    });
    vi.stubGlobal("fetch", f);
    stop = startBilling();
    await tick(0);
    expect(billingSnap()).toEqual({ on: false, email: null, me: null, error: null });
    expect(f).toHaveBeenCalledTimes(1); // vypnuto: ani za přihlášeného se neptá na nic dalšího
    ans.on = true;
    await tick(60_000);
    expect(billingSnap()).toMatchObject({ on: true, email: "x@example.test", me: { state: "active" } });
    ans.on = null;
    await tick(35_000); // první nezdar ještě nic nemění
    expect(billingSnap().on).toBe(true);
    await tick(25_000);
    expect(billingSnap()).toMatchObject({ on: false, email: null });
    expect(mem.has(SESSION_KEY)).toBe(true);
    ans.on = true;
    await tick(60_000);
    expect(billingSnap()).toMatchObject({ on: true, email: "x@example.test" });
    ans.on = false;
    await tick(60_000);
    expect(billingSnap().on).toBe(false);
  });
  it("chybějící migrace (404): vypnuto a další dotaz až za 10 minut; skrytá karta se neptá", async () => {
    vi.useFakeTimers();
    page("http://127.0.0.1:3000");
    g.__mncadBilling = "http://127.0.0.1:1";
    const f = vi.fn(async () => new Response("{}", { status: 404 }));
    vi.stubGlobal("fetch", f);
    stop = startBilling();
    await tick(590_000);
    expect(f).toHaveBeenCalledTimes(1);
    expect(billingSnap().on).toBe(false);
    doc.hidden = true;
    await tick(3_600_000);
    expect(f).toHaveBeenCalledTimes(1);
    doc.hidden = false;
  });
  it("prošlé přihlášení se obnoví jednou i při souběhu; odmítnuté odhlásí", async () => {
    page("http://127.0.0.1:3000");
    mem.set(SESSION_KEY, JSON.stringify({ access: "a", refresh: "r1", exp: 0, email: "x@example.test" }));
    let queue: Promise<unknown> = Promise.resolve();
    vi.stubGlobal("navigator", { locks: { request: (_: string, fn: () => Promise<unknown>) => (queue = queue.then(fn, fn)) } });
    g.__mncadBilling = "http://127.0.0.1:1";
    const seen: string[] = [];
    let dead = false;
    vi.stubGlobal("fetch", async (u: string, i: RequestInit) => {
      seen.push(u.includes("/token") ? "token" : String((i.headers as Record<string, string>).Authorization));
      if (u.includes("/token")) return dead ? new Response("{}", { status: 400 }) : new Response(JSON.stringify({ access_token: "b", refresh_token: "r2", expires_in: 3600, user: { email: "x@example.test" } }));
      return dead ? new Response("{}", { status: 401 }) : new Response('{"enabled":true,"state":"active"}');
    });
    await Promise.all([loadMe(), loadMe()]);
    expect(seen).toEqual(["token", "Bearer b", "Bearer b"]);
    expect(billingSnap()).toMatchObject({ email: "x@example.test", me: { state: "active" } });
    dead = true;
    await loadMe();
    expect(mem.has(SESSION_KEY)).toBe(false);
    expect(billingSnap()).toMatchObject({ email: null, error: { kind: "auth" } });
  });  it("odkaz z e-mailu sám nepřihlásí; obnova hesla vydá klíč jen jednou", () => {
    const st = new Map([[AUTH_STASH_KEY, "#access_token=cizi&refresh_token=r&type=signup"]]);
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => st.get(k) ?? null, removeItem: (k: string) => st.delete(k) });
    page("http://127.0.0.1:3000");
    expect(takeMailLink()).toEqual({ kind: "confirmed" });
    expect(mem.size).toBe(0);
    st.set(AUTH_STASH_KEY, "#access_token=t&type=recovery");
    // formulář se může vytvořit dvakrát, odkaz zahodí až jeho použití
    expect([takeMailLink(), takeMailLink()]).toEqual([{ kind: "reset", token: "t" }, { kind: "reset", token: "t" }]);
    dropMailLink();
    expect(takeMailLink()).toBeNull();
    st.set(AUTH_STASH_KEY, "#error=access_denied&error_code=otp_expired");
    expect(takeMailLink()).toEqual({ kind: "expired" });
  });
  it("nečekaná odpověď serveru se ohlásí sama, bez e-mailu a klíče; výpadek sítě a chybějící migrace ne", async () => {
    page("https://www.mnastrojarna.cz");
    mem.set(SESSION_KEY, JSON.stringify({ access: "tajny-klic", refresh: "r", exp: Date.now() + 1e7, email: "nekdo@example.test" }));
    const ask = async (reply: () => Promise<Response>) => {
      const mark = kernelFailMark();
      vi.stubGlobal("fetch", reply);
      await loadMe();
      return { sent: kernelFailsSince(mark), kind: billingSnap().error?.kind };
    };
    const a = await ask(async () => new Response("<html>502 nekdo@example.test</html>", { status: 502 }));
    expect(a).toEqual({ sent: [{ op: "js.w28tarify.cad_billing_me", text: "billing server: HTTP 502" }], kind: "server" });
    const b = await ask(async () => new Response(JSON.stringify({ code: "42P01", message: "nekdo@example.test" }), { status: 400 }));
    expect(b.sent).toEqual([{ op: "js.w28tarify.cad_billing_me", text: "billing server: HTTP 400 42P01" }]);
    expect((await ask(async () => new Response("<html>", { status: 200 }))).sent).toHaveLength(1);
    expect(await ask(async () => Promise.reject(new TypeError("Failed to fetch")))).toEqual({ sent: [], kind: "network" });
    expect(await ask(async () => new Response("{}", { status: 404 }))).toEqual({ sent: [], kind: "missing" });
  });
});
