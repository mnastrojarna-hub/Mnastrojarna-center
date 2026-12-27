/** Vlna 28 (TA28-03, TA28-05): čtení výpisů, QR platba, slova ke stavům a vypínač. Všechny údaje jsou umělé. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../i18n";
import { billingText, BillingError, billingSnap, loadMe, startBilling, type BillingMe } from "./api";
import { decodeStatement, judge, parseAmount, parseDay, readStatement, StatementError } from "./bank";
import { billingConfig, SESSION_KEY } from "./config";
import { accountText, spayd, toIban } from "./spayd";
import { dayText, moneyText, stateLabel, STATES, stateText } from "./state";

const utf = (s: string) => new TextEncoder().encode(s);
/** jen znaky použité ve zkoušce */
const CP: Record<string, number> = { á: 0xe1, č: 0xe8, é: 0xe9, í: 0xed, ě: 0xec, ř: 0xf8, š: 0x9a, ú: 0xfa, ů: 0xf9, ý: 0xfd, ž: 0x9e, Č: 0xc8 };
const win = (s: string) => Uint8Array.from([...s].map((c) => CP[c] ?? c.charCodeAt(0)));

describe("výpis z banky – CSV", () => {
  it("úvodní řádky, středník, Windows-1250, desetinná čárka; odchozí a cizí měna se nevezmou", () => {
    const r = readStatement(win('Výpis z účtu;0000000000/0100\r\nObdobí;1.1.2027 - 31.1.2027\r\n\r\n"ID pohybu";"Datum";"Objem";"Měna";"Protiúčet";"Název protiúčtu";"VS"\r\n"0123";"05.01.2027";"1 210,00";"CZK";"1/0100";"Žlutý, ""kůň"" a.s.";"0002800001"\r\n"124";"06.01.2027";"-500,00";"CZK";"2/0100";"X";""\r\n"125";"06.01.2027";"50,00";"EUR";"2/0100";"Y";"2800001"\r\n'));
    expect(r).toEqual({ moves: [{ ref: "2027-01-05/123", on: "2027-01-05", amount: 121000, symbol: 2800001 }], skipped: 2, bad: 0 });
    expect(JSON.stringify(r)).not.toMatch(/kůň|0100/);
  });
  it("čárka jako oddělovač, tečka desetinná, UTF-8 s BOM, konec řádku v uvozovkách", () => {
    const r = readStatement(utf('\ufeffDatum zaúčtování,Částka,Měna účtu,Variabilní symbol,Zpráva\n2027-01-05,"1,210.50",CZK,2800002,"dva\nřádky"\n'));
    expect(r.moves).toEqual([{ ref: "2027-01-05/121050/2800002#1", on: "2027-01-05", amount: 121050, symbol: 2800002 }]);
  });
  it("tabulátor, směr úhrady místo znaménka, symbol jen ve zprávě", () => {
    const r = readStatement(utf("Datum provedení\tSměr úhrady\tČástka v měně účtu\tZpráva\n5. 1. 2027\tPříchozí\t1210\tplatba VS:2800003\n5. 1. 2027\tOdchozí\t99\tnájem\n"));
    expect(r.moves).toMatchObject([{ amount: 121000, symbol: 2800003 }]);
    expect(r.skipped).toBe(1);
  });
  it("zvláštní sloupec příjmů; součtový řádek není pohyb, vadný řádek se spočítá", () => {
    const r = readStatement(utf("Datum;Výdaj;Příjem;VS\n01.02.2027;100,00;;1\n02.02.2027;;200,00;2\n31.02.2027;;5,00;2\nCelkem;;;\n"));
    expect(r).toMatchObject({ moves: [{ amount: 20000, symbol: 2 }], skipped: 1, bad: 1 });
  });
  it("stejné platby bez čísla pohybu mají každá svůj klíč a opakované čtení dá totéž", () => {
    const f = utf("Datum;Částka;VS\n01.02.2027;10;5\n01.02.2027;10;5\n");
    const refs = readStatement(f).moves.map((m) => m.ref);
    expect(new Set(refs).size).toBe(2);
    expect(readStatement(f).moves.map((m) => m.ref)).toEqual(refs);
  });
  it("jiný soubor než výpis odmítne", () => {
    expect(() => readStatement(utf("ahoj;svete\n1;2\n"))).toThrow(StatementError);
  });
  it("UTF-16 z některých bank", () => {
    const s = "\ufeffDatum;Částka\n";
    expect(decodeStatement(Uint8Array.from([...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])))).toContain("Částka");
  });
});

describe("výpis z banky – GPC/ABO", () => {
  const veta = (o: { id: string; castka: number; kod: string; vs: string; den: string; mena?: string }) =>
    `075${"0".repeat(16)}${"1".repeat(16)}${o.id.padStart(13, "0")}${String(o.castka).padStart(12, "0")}${o.kod}${o.vs.padStart(10, "0")}${"0001000308"}${"0".repeat(10)}${o.den}${"UMĚLÝ PLÁTCE".padEnd(20)}0${o.mena ?? "0203"}${o.den}`;
  it("vezme jen příchozí koruny; storno a odchozí ne", () => {
    const text = [`074${"0".repeat(16)}UMĚLÝ ÚČET`, veta({ id: "77", castka: 121000, kod: "2", vs: "2800001", den: "050127" }), veta({ id: "78", castka: 500, kod: "1", vs: "1", den: "050127" }), veta({ id: "79", castka: 500, kod: "5", vs: "1", den: "050127" }), veta({ id: "80", castka: 500, kod: "2", vs: "1", den: "050127", mena: "0978" }), veta({ id: "0", castka: 1, kod: "2", vs: "", den: "060127" })].join("\r\n");
    expect(readStatement(win(text))).toEqual({ moves: [{ ref: "2027-01-05/77", on: "2027-01-05", amount: 121000, symbol: 2800001 }, { ref: "2027-01-06/1/-#1", on: "2027-01-06", amount: 1, symbol: null }], skipped: 3, bad: 0 });
  });
});

it("částky a dny", () => {
  expect(["1 210,00", "1\u00a0210,00", "1.210,00", "1,210.00", "+1210", "1210,00 CZK", "1.210", "1210,5", "-0,01", "1 234 567,89", "0,00", "1210,000", "", "abc", "1,2,3"].map(parseAmount)).toEqual([121000, 121000, 121000, 121000, 121000, 121000, 121000, 121050, -1, 123456789, 0, null, null, null, null]);
  expect(["5.1.2027", "05/01/2027 13:20", "20270105", "2027-01-05T10:00", "5.1.27", "31.2.2027", "x"].map(parseDay)).toEqual(["2027-01-05", "2027-01-05", "2027-01-05", "2027-01-05", "2027-01-05", null, null]);
});

it("posouzení plateb: jiná platba na stejný účet se sama neodesílá", () => {
  const open = [{ symbol: 2800001, total: 121000, firm: "A" }];
  expect([[121000, 2800001], [121001, 2800001], [500, 2800009], [121000, 77], [500, 77], [500, null]].map(([amount, symbol]) => judge({ amount: amount!, symbol }, open).kind)).toEqual(["pays", "amount", "closed", "guess", "other", "other"]);
});

describe("číslo účtu a QR platba", () => {
  it("české číslo ↔ IBAN, překlep neprojde", () => {
    expect(toIban("19-2000145399/0800")).toBe("CZ6508000000192000145399"); // příklad z normy
    expect(toIban("CZ65 0800 0000 1920 0014 5399")).toBe("CZ6508000000192000145399");
    expect(accountText("CZ6508000000192000145399")).toBe("19-2000145399/0800");
    for (const t of ["19-2000145398/0800", "CZ6508000000192000145398", "2000145399", "", "SK6508000000192000145399", "0000000000/0800"]) expect(toIban(t), t).toBeNull();
  });
  it("SPAYD: částka s tečkou a dvěma místy, symbol, koruny", () => {
    expect(spayd("CZ6508000000192000145399", 121050, 2800001)).toBe("SPD*1.0*ACC:CZ6508000000192000145399*AM:1210.50*CC:CZK*X-VS:2800001*MSG:MNCAD 2800001");
  });
});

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
  it("chyby databáze srozumitelně", () => {
    expect(billingText(new BillingError("db", "53400", "Tarif dovoluje nejvýš 5 lidí"))).toBe("Tarif dovoluje nejvýš 5 lidí");
    expect(billingText(new BillingError("db", "23505", "duplicate key value violates…"))).toMatch(/evidenci/);
    setLang("en"); // hlášky databáze se překládají slovníkem
    expect(billingText(new BillingError("db", "22023", "Sebe odebrat nejde"))).not.toMatch(/Sebe/);
  });
});

describe("vypínač", () => {
  const g = globalThis as Record<string, unknown>;
  afterEach(() => {
    vi.unstubAllGlobals();
    delete g.__mncadBilling;
  });
  it("výchozí stav: nic se nenabízí ani neposílá; cizí adresa zkoušky se nevezme", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    startBilling();
    expect(billingConfig()).toBeNull();
    g.__mncadBilling = "https://example.test";
    expect(billingConfig()).toBeNull();
    await loadMe();
    expect(f).not.toHaveBeenCalled();
    expect(billingSnap().me).toBeNull();
  });
  it("nepřihlášený se při otevření neptá; chybějící migrace (404) nic neukáže", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 404 }));
    vi.stubGlobal("fetch", f);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    g.__mncadBilling = "http://127.0.0.1:1";
    startBilling();
    expect(f).not.toHaveBeenCalled();
    await loadMe();
    expect(billingSnap()).toMatchObject({ me: null, error: { kind: "missing" } });
  });
  it("prošlé přihlášení se obnoví jednou i při souběhu; odmítnuté odhlásí", async () => {
    const mem = new Map([[SESSION_KEY, JSON.stringify({ access: "a", refresh: "r1", exp: 0, email: "x@example.test" })]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) });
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
  });
});
