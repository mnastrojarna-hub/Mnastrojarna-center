import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkFeature = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ checkFeature }));

import * as actions from "./mncad";

const KEY = `mncad_admin_${"0a".repeat(20)}`;
const fetchMock = vi.fn();
const reply = (status: number, body: unknown) => fetchMock.mockResolvedValue(new Response(body === null ? null : JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock.mockReset());
  vi.stubEnv("MNCAD_ADMIN_KEY", KEY);
  checkFeature.mockReset().mockResolvedValue({ user: { id: "u1", email: "správce@example.test" } });
});

describe("akce záložky MCAD", () => {
  it("bez práva neodejde nic, a to u žádné akce", async () => {
    checkFeature.mockResolvedValue({ error: "Nemáš oprávnění." });
    for (const [name, fn] of Object.entries(actions)) {
      const r = await (fn as (...a: unknown[]) => Promise<unknown>)(name === "mncadPayments" ? [] : {}, 1, 1, 1);
      expect(r, name).toEqual({ ok: false, error: "Nemáš oprávnění." });
    }
    expect(checkFeature.mock.calls.every(([f]) => f === "mncad")).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("klíč správy a jméno správce jdou v hlavičkách, výsledek klíč neobsahuje", async () => {
    reply(204, null);
    const r = await actions.mncadEnable(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/rest\/v1\/rpc\/cad_billing_admin_enable$/);
    expect(init.headers).toMatchObject({ "x-mncad-admin-key": KEY, "x-mncad-admin-who": "spr?vce@example.test" });
    expect(init.body).toBe('{"p_on":true}');
    expect(JSON.stringify(r)).not.toContain(KEY);
  });
  it("klíč vložený i s tabulkou, uvozovkami nebo zalomením se použije; necelý klíč řekne, co je špatně", async () => {
    for (const raw of [`| new_admin_key |\n| --- |\n| ${KEY} |`, `[{"new_admin_key":"${KEY}"}]`, `\u200b${KEY}\r\n`, `${KEY.slice(0, 30)}\n${KEY.slice(30)}`]) {
      vi.stubEnv("MNCAD_ADMIN_KEY", raw);
      reply(204, null);
      await actions.mncadEnable(false);
      expect(fetchMock.mock.lastCall![1].headers["x-mncad-admin-key"]).toBe(KEY);
    }
    fetchMock.mockClear();
    for (const raw of ["mncad_admin_…", "select cad_billing_private.new_admin_key('CRM');", KEY.slice(0, -1)]) {
      vi.stubEnv("MNCAD_ADMIN_KEY", raw);
      const r = await actions.mncadVoid(1);
      expect(r.ok || r.error).toContain("40 znaků");
      expect(JSON.stringify(r)).not.toContain(raw);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("z výpisu odejdou jen čtyři údaje", async () => {
    reply(200, { matched: 1, unmatched: 0, known: 0 });
    await actions.mncadPayments([{ ref: "a", on: "2026-12-01", amount: 100, symbol: 5, name: "Plátce" } as never]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ p_rows: [{ ref: "a", on: "2026-12-01", amount: 100, symbol: 5 }] });
  });
  it("chyby řekne slovy a cizí hlášku databáze neukáže", async () => {
    vi.stubEnv("MNCAD_ADMIN_KEY", "");
    expect(await actions.mncadVoid(1)).toMatchObject({ error: expect.stringContaining("MNCAD_ADMIN_KEY") });
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubEnv("MNCAD_ADMIN_KEY", KEY);
    for (const [status, body, text] of [
      [404, {}, "migrace"], [403, { code: "42501", message: "Klíč správy neplatí" }, "Klíč správy neplatí."],
      [409, { code: "23505", message: "duplicate key" }, "IČO"], [500, { code: "XX000", message: "tajné" }, "(XX000)"],
    ] as const) {
      reply(status, body);
      const r = await actions.mncadVoid(1);
      expect(r.ok || r.error).toContain(text);
      expect(JSON.stringify(r)).not.toContain("tajné");
    }
    fetchMock.mockRejectedValue(new Error("síť"));
    expect(await actions.mncadVoid(1)).toMatchObject({ error: expect.stringContaining("neodpovídá") });
  });
  it("klíč správy čte jen modul určený serveru", () => {
    const src = readFileSync("src/lib/mncad/server.ts", "utf8");
    expect(src.startsWith('import "server-only"')).toBe(true);
    expect(src).not.toContain("NEXT_PUBLIC");
  });
});
